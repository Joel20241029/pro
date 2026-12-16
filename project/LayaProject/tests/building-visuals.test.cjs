const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs');
const build = process.env.DAIDAI_TEST_BUILD;
const { buildingLayoutId } = require(path.join(build, 'view/BuildingLayout.js'));
const { layouts } = require('../../../res/native/buildings.json');
const { VILLAGE_PROPS, TOWER_VIEW } = require(path.join(build, 'view/VillageScene.js'));
const recipe = require('../../../res/source/asset_recipe.json');
const frames = new Set(recipe.assets.filter(a => a.runtime).map(a => a.id));
const kinds = ['HOUSE', 'GATE', 'CANNON', 'PATROL', 'HEARTH'];

// Sprite matrix semantics are isolated here; actual .mc decoding/rendering is also checked in the editor.
class Sprite {
 constructor() { Object.assign(this, { children: [], x: 0, y: 0, width: 0, height: 0, scaleX: 1, scaleY: 1, rotation: 0, alpha: 1, visible: true, anchorX: 0, anchorY: 0 }); this.graphics = { calls: [], drawLines() {}, drawLine() {}, drawPoly() {}, drawCircle() {}, drawEllipse() {}, save() {}, restore() {}, alpha() {}, clear() { this.calls=[]; }, drawImage(...args) { this.calls.push(args); } }; }
 get pivotX() { return this.anchorX * this.width; } get pivotY() { return this.anchorY * this.height; }
 addChild(n) { if (n.parent) n.parent.children.splice(n.parent.children.indexOf(n), 1); n.parent = this; this.children.push(n); return n; }
 destroyChildren() { this.children.slice().forEach(n => n.destroy(true)); }
 destroy() { this.destroyChildren(); if (this.parent) this.parent.children.splice(this.parent.children.indexOf(this), 1); this.parent = null; }
 getChildByName(name) { return this.children.find(n => n.name === name); }
 pos(x, y) { this.x = x; this.y = y; return this; } size(w, h) { this.width = w; this.height = h; return this; }
 pivot(x, y) { this.anchorX = x / this.width; this.anchorY = y / this.height; return this; } scale(x, y) { this.scaleX = x; this.scaleY = y; return this; }
 addComponent() { const owner = this; return { autoPlay: false, clip: null, gotoAndStop(t) { this.time = t; const v = t <= .5 ? t * 2 : (t - .5) * 2; owner[this.clip.kind === 'upgrade' ? 'scaleY' : 'rotation'] = this.clip.kind === 'upgrade' ? (t <= .5 ? .3 + .78 * v : 1.08 - .08 * v) : (t <= .5 ? -18 + 23 * v : 5 - 5 * v); } }; }
 localToGlobal(point, copy, relative) { let n = this, x = point.x, y = point.y; while (n && n !== relative) { const r = n.rotation * Math.PI / 180, xx = (x - n.pivotX) * n.scaleX, yy = (y - n.pivotY) * n.scaleY; x = n.x + xx * Math.cos(r) - yy * Math.sin(r); y = n.y + xx * Math.sin(r) + yy * Math.cos(r); n = n.parent; } return { x, y }; }
}
global.Laya = { Sprite, Text: class extends Sprite { static SHRINK = 'shrink'; }, Point: class { constructor(x, y) { this.x = x; this.y = y; } }, Rectangle: class { constructor(x,y,width,height) { Object.assign(this,{x,y,width,height}); } }, AnimatorClip2D: class {} };
const { BuildingVisuals } = require(path.join(build, 'view/BuildingVisuals.js'));
const { BuildingAmbient } = require(path.join(build, 'view/BuildingAmbient.js'));
const clips = new Map(recipe.animations.animations.map(clip => [clip.id, clip]));
const art = { get: id => { assert(frames.has(id), id); return id; }, animation: id => clips.get(id), frameId: (id, time, animated = true) => {
 const clip = clips.get(id); assert(clip, id); return animated ? clip.frameIds[Math.floor(time * clip.fps) % clip.frameIds.length] : clip.restFrame;
}, buildingLayouts: layouts, buildingUpgrade: { kind: 'upgrade', duration: () => .6 }, buildingAttack: { kind: 'attack', duration: () => .3 } };
const create = () => { const world = new Sprite(), owner = new Sprite().size(128, 128).pos(200, 300); owner.name = 'test'; world.addChild(owner); return { world, owner, visual: new BuildingVisuals(owner, art) }; };
const descendants = n => [n, ...n.children.flatMap(descendants)];

test('each native prefab has one fixed static body for all levels and rooms', () => {
 const source = path.resolve(__dirname, '../../../res/editor/BuildingWorkshop/assets/buildingAuthoring/prefabs');
 assert.deepEqual(fs.readdirSync(source).filter(f => f.endsWith('.lh') && !['FARM.lh','LOGGING.lh'].includes(f)).sort(), kinds.map(k => k + '.lh').sort());
 assert.equal(Object.keys(layouts).length, kinds.length);
 for (const kind of kinds) {
  const id = buildingLayoutId(kind);
  assert.equal(id, `${kind}_1_1`);
  assert.deepEqual(layouts[id].sort, { x: 64, y: 120 });
  const { visual: v } = create();
  v.sync(kind, 1, true);
  const body = v.body, texture = body.getChildByName('Structure').texture;
  for (const level of [2, 12, 13, 50, 100, 1000, 9999]) {
   v.sync(kind, level, false);
   assert.equal(v.body, body);
   assert.equal(body.getChildByName('Structure').texture, texture);
   assert.equal(body.scaleY, 1);
   assert.equal(v.parts.scaleX, 1.25);
  }
 }
 assert(frames.has('motion_patrol_icon')); // Historical layout art is still in the shared atlas.
 assert(!require(path.join(build, 'view/config/VillageSceneConfig.js')).VILLAGE_PROPS.some(p => p.id === 'building:patrol'));
});

test('the approved animations only replace local components with small registered frames', () => {
 const assets = new Map(recipe.assets.map(a=>[a.id,a]));
 for (const kind of kinds) {
  const { visual: v, owner } = create();
  v.sync(kind, 25, true);
  const nodes = descendants(owner).filter(n=>/^Loop:|^Attack:|^GateDoors$/.test(n.name));
  if (kind === 'CANNON') {
   assert.equal(nodes.length, 0, 'the cannon uses its aiming frames');
   continue;
  }
  assert(nodes.length, kind);
  for (const node of nodes) {
   const id = node.name === 'GateDoors' ? 'motion_gate_doors' : node.name.split(':')[1];
   const anim = clips.get(id);
   assert(anim.frameIds.length > 1);
   assert(node.width * node.height < 128 * 128);
   assert(anim.frameIds.every(frame => assets.get(frame)?.runtime && assets.get(frame)?.animation===id));
   assert(anim.frameIds.every(frame => assets.get(frame).width===Math.round(node.width*1.25) && assets.get(frame).height===Math.round(node.height*1.25)));
  }
  const target = nodes.find(n=>n.name.startsWith('Loop:'));
  if (target) {
   const first = target.texture;
   v.advance(.49, true, true);
   assert.notEqual(target.texture, first);
  }
 }
 assert.equal(clips.has('hearth_burn'), false);
});

test('house, patrol, committee and factory add local light cycles alongside their original actions', () => {
 for (const [kind, name] of [['HOUSE','WindowGlow'],['PATROL','PatrolLanternGlow']]) {
  const { visual, owner } = create();
  visual.sync(kind,1,true);
  const existing = descendants(owner).find(node=>node.name.startsWith('Loop:'));
  const lamp=descendants(owner).find(node=>node.name===name);
  const before={alpha:lamp.alpha,texture:existing.texture};
  visual.advance(.8);
  assert(lamp.alpha>before.alpha);
  assert.notEqual(existing.texture,before.texture);
  assert.equal(lamp.mouseEnabled,false);
  visual.sync(kind,1,true);
  assert.equal(lamp.alpha,before.alpha);
 }

 const scene = new BuildingAmbient(art), committee = new Sprite().size(156,141), factory = new Sprite().size(540,452);
 scene.bindWindow(committee,'committee');
 scene.bindFactory(factory);
 const window = committee.getChildByName('WindowGlow');
 const status = descendants(factory).find(node=>node.name==='FactoryStandbyLamp');
 const rotor = descendants(factory).find(node=>node.name==='FactoryFanRotor');
 scene.advance(.8,false,false);
 assert(window.alpha>.18 && status.alpha>.18);
 assert(rotor.rotation>0);
 scene.advance(.8,false,false,true);
 scene.advance(1.06,false,false,true);
 assert(rotor.rotation>0);
 assert(descendants(factory).some(node=>node.name?.startsWith('FactoryTrace:') && node.alpha>0));
});

test('expanding without more visible rooms and consecutive upgrades each play a cue', () => {
 const { visual: v } = create();
 v.sync('HOUSE', 3, true);
 const root = v.parts.children[0];
 v.sync('HOUSE', 4, false);
 v.sync('HOUSE', 5, false);
 assert.equal(v.parts.children[0], root);
 for (let i = 0; i < 2; i++) {
  assert(v.beginVisibleUpgrade());
  assert(!v.beginVisibleUpgrade());
  v.advance(.3);
  assert(v.upgradeFlare() > .98);
  v.advance(.3);
  assert.equal(v.upgradeFlare(), 0);
 }
 assert(!v.beginVisibleUpgrade());
});

test('both walls share an unlettered fence, each sign and the hinged doors have their own art', () => {
 const { WORLD_ART } = require(path.join(build, 'view/config/WorldArtConfig.js'));
 const walls = VILLAGE_PROPS.filter(p => p.id.startsWith('wall:'));
 assert.equal(walls.length, 2);
 assert.equal(walls[0].frame, walls[1].frame);
 const pieces = [walls[0].frame, WORLD_ART.villageSign.frame, WORLD_ART.friendshipSign.frame,
  WORLD_ART.westFlowers.frame, WORLD_ART.eastFlowers.frame];
 assert.equal(new Set(pieces).size, pieces.length);
 for (const id of pieces) assert(frames.has(id), id);
 assert(!frames.has('building_palisade_west') && !frames.has('building_palisade_east'));
 const {visual, owner} = create();
 const gate = VILLAGE_PROPS.find(p => p.id === 'building:gate');
 owner.size(gate.size, gate.size);
 visual.sync('GATE', 1, true);
 const arch = visual.body.getChildByName('Structure'), leaves = visual.body.getChildByName('GateDoors');
 // Match the 652 x 498 gate window from the approved 1859 px wide painting on a 720 px stage.
 assert(Math.abs(arch.width * visual.parts.scaleX - 720 * 652 / 1859) < 1);
 assert(Math.abs(arch.height * visual.parts.scaleY - 720 * 498 / 1859) < 1);
 assert(Math.abs(arch.x + arch.width / 2 - (leaves.x + leaves.width / 2)) < 1e-6);
 assert(Math.abs(arch.y + arch.height - layouts.GATE_1_1.sort.y) < 1e-6);
 const door = clips.get('motion_gate_doors');
 assert.equal(door.fps, 10);
 assert.equal(door.frameIds.length, 13);
 const hashes = door.frameIds.map(id => recipe.assets.find(a => a.id === id).provenance.outputHash);
 assert.equal(hashes[0], hashes.at(-1));
 assert.notEqual(hashes[0], hashes[6]);
});

test('daytime crossings hold the leaves open; night closes them and dawn plays one opening cycle', () => {
 const {visual} = create();
 visual.sync('GATE', 1, true, true);
 const door = visual.body.getChildByName('GateDoors'), clip = clips.get('motion_gate_doors');
 const advance = (frames,night,traffic) => { for(let i=0;i<frames;i++) visual.advance(1/clip.fps,night,traffic); };
 advance(20,false,true);
 assert.equal(door.texture,clip.frameIds[Math.floor(clip.frameIds.length/2)]);
 advance(20,false,false);
 assert.equal(door.texture,clip.restFrame);
 advance(20,false,true); advance(1,true,true);
 assert.equal(door.texture,clip.restFrame);
 advance(5,false,false); assert.notEqual(door.texture,clip.restFrame);
 advance(20,false,false); assert.equal(door.texture,clip.restFrame);
});

test('body upgrades preserve ground pivot, stable reuse and precise readable level badge', () => {
 const { owner, visual: v } = create(); owner.scaleX = -1;
 v.sync('CANNON', 13, true); assert.equal(v.badge.text, '13'); assert.equal(v.badge.scaleX, -1); assert.equal(v.upgrading, false);
 const root = v.parts.children[0]; v.sync('CANNON', 13, false); assert.equal(root, v.parts.children[0]);
 v.sync('CANNON', 14, false); assert.equal(v.upgrading, false); assert.equal(v.beginVisibleUpgrade(), true); assert.equal(v.beginVisibleUpgrade(), false); assert.equal(v.upgrading, true); v.advance(.3); assert.equal(v.body.scaleY, 1); assert.notEqual(v.parts.scaleY, v.bodyScale); assert.deepEqual([owner.x, owner.y, owner.pivotX, owner.pivotY], [200, 300, 64, 120]);
 v.advance(.3); assert.equal(v.upgrading, false); assert.equal(v.parts.scaleY, v.bodyScale); v.sync('CANNON', 15, false); v.sync('CANNON', 15, true); assert.equal(v.upgrading, false);
 v.sync('GATE', 1000, true); assert.equal(v.badge.text, '1000'); assert.equal(v.badge.wordWrap, false); assert.equal(v.badge.overflow, 'shrink');
 v.sync(null, 0, false); assert.equal(v.parts.children.length, 0); assert.equal(v.badge.visible, false);
});

test('replacing a queued or playing upgrade with an empty pad cancels it and permits later upgrades', () => {
 for (const playing of [false, true]) {
  const { visual: v } = create();
  v.sync('CANNON', 1, true); v.sync('CANNON', 2, false);
  if (playing) { assert(v.beginVisibleUpgrade()); v.advance(.1); }
  v.sync(null, 0, false);
  assert.equal(v.beginVisibleUpgrade(), false); assert.equal(v.upgrading, false);
  assert.doesNotThrow(() => v.advance(.3));
  v.sync('CANNON', 1, false); assert.equal(v.beginVisibleUpgrade(), false);
  v.sync('CANNON', 2, false); assert(v.beginVisibleUpgrade());
  v.advance(.6); assert.equal(v.upgrading, false);
 }
});

test('cosmetic rebuilds preserve queued upgrades while a fresh village cancels an identical key', () => {
 const { visual: v } = create();
 v.sync('GATE', 1, true); v.sync('GATE', 2, false); v.sync('GATE', 2, false, true);
 assert(v.beginVisibleUpgrade()); v.advance(.6);
 v.sync('CANNON', 2, true); v.sync('CANNON', 3, false); v.sync('CANNON', 3, false, false, -1);
 assert(v.beginVisibleUpgrade()); v.advance(.6);
 v.sync('CANNON', 4, false); v.sync('CANNON', 4, true);
 assert.equal(v.beginVisibleUpgrade(), false); assert.doesNotThrow(() => v.advance(.6));
});

test('every tower keeps its weapon below the HUD with short and tall device HUDs', () => {
 const { GameLayout } = require(path.join(build, 'view/GameLayout.js'));
 const { frames: regions } = require('../../../res/atlases/frames.json');
 const { HUD } = require(path.join(build, 'view/config/HudConfig.js'));
 const profiles = [[320,568,20,568,24,56,222], [320,568,20,568,24,56,187], [390,844,47,810,44,76,292]];
 for (const [w,h,safeTop,safeBottom,menuTop,menuBottom,menuLeft] of profiles) {
 const layout = new GameLayout({windowWidth:w,windowHeight:h,statusBarHeight:safeTop,safeArea:{top:safeTop,bottom:safeBottom,left:0,right:w}},
     {width:w-10-menuLeft,height:menuBottom-menuTop,top:menuTop,bottom:menuBottom,left:menuLeft,right:w-10});
 const { layoutVillage } = require(path.join(build, 'view/VillageScene.js'));
 const scene = layoutVillage(layout);
 for(const [padIndex, pad] of scene.pads.entries()) for(const kind of ['CANNON']) for(const level of [1,12]) {
  const {world,owner,visual}=create();owner.size(TOWER_VIEW.size,TOWER_VIEW.size).pos(pad.x,pad.y+(TOWER_VIEW.top+TOWER_VIEW.size*15/16)*scene.towerScale);
  owner.scale(scene.towerScale,scene.towerScale);
  visual.sync(kind,level,true,false,TOWER_VIEW.facing[padIndex]);
  const shot = {tower: 0, tick:0};
  const { RULE } = require(path.join(build, 'game/GameConfig.js'));
  const battle = { outcome: null };
  const pivot=visual.weaponAnchor();
  for(let index=0;index<9;index++) {
   const angle=(index/8-.5)*Math.PI;
   visual.updateAttack(battle,0,[{...shot,tick:index,x:pivot.x+100*Math.cos(angle)*TOWER_VIEW.facing[padIndex],y:pivot.y-100*Math.sin(angle)}],(index+1)*RULE.step,y=>y);
   for(const node of descendants(owner).filter(n=>n.texture)) {
    let visible=true;for(let n=node;n;n=n.parent)if(!n.visible)visible=false;if(!visible)continue;
    const f=regions[node.texture],x=f.trimOffset.x/f.sourceSize.w*node.width,y=f.trimOffset.y/f.sourceSize.h*node.height;
    const right=x+(f.rotated ? f.rect.h : f.rect.w)/f.sourceSize.w*node.width;
    const bottom=y+(f.rotated ? f.rect.w : f.rect.h)/f.sourceSize.h*node.height;
    for(const [px,py] of [[x,y],[right,y],[x,bottom],[right,bottom]]) {
     const point=node.localToGlobal({x:px,y:py},false,world);
     const leftChip = point.x >= layout.resourcesX && point.x <= layout.resourcesX + HUD.top.statusWidth;
     const minimum = leftChip ? layout.statusY + HUD.top.statusHeight : menuBottom * 720 / w;
     assert(point.y >= minimum, `${w}/${menuLeft} pad ${padIndex + 1}: ${kind}:${level} ${node.name} clips HUD by ${minimum-point.y}`);
    }
   }
  }
 }
 }
});

test('cannon support remains within the center of its stone deck on either bank', () => {
 for(const facing of [-1,1]){
  const {visual,owner}=create();visual.sync('CANNON',1,true,false,facing);
  assert(Math.abs(visual.weaponAnchor().x-owner.x)<10);
 }
});

test('authored hard footprints remain inside the pre-reserved navigation base', () => {
 assert(!VILLAGE_PROPS.some(p=>p.id==='building:house-a'));
 const propFor = { GATE: ['building:gate'], CANNON: ['tower:0'] };
 for (const [id, layout] of Object.entries(layouts)) {
  for (const region of [layout.bounds, layout.footprint, ...(layout.aboveFootprint ? [layout.aboveFootprint] : [])]) {
   assert(Object.values(region).every(Number.isFinite), id); assert(region.width >= 0 && region.height >= 0, id);
  }
  const kind = id.split('_')[0], r = layout.footprint;
  for (const name of propFor[kind] ?? []) {
   const p = VILLAGE_PROPS.find(p => p.id === name), s = p.size / 128, base = p.footprint;
   assert(p.x + (r.x - 64) * s >= base.left && p.x + (r.x + r.width - 64) * s <= base.right, id + ' width');
   assert(p.y + (r.y - 120) * s >= base.top && p.y + (r.y + r.height - 120) * s <= base.bottom, id + ' depth');
  }
 }
});

test('factory frontage uses one signed image and retires both production prefab layouts', () => {
 const factory=VILLAGE_PROPS.find(p=>p.id==='building:factory');
 assert(factory && frames.has(factory.frame));
 assert(!layouts.FARM_1_1 && !layouts.LOGGING_1_1);
 assert(!VILLAGE_PROPS.some(p=>p.id==='building:farm'||p.id==='building:logging'));
});

test('factory runs a local light sequence and coasts to idle when work stops', () => {
 const { BuildingAmbient } = require(path.join(build, 'view/BuildingAmbient.js'));
 const body = new Sprite().size(540, 452).pos(552, 1018);
 const clock = new BuildingAmbient(art);
 clock.bindFactory(body);
 const nodes = descendants(body), rotor = nodes.find(n => n.name === 'FactoryFanRotor');
 const lights = nodes.filter(n => n.name?.startsWith('FactoryLight:'));
 const vents = nodes.find(n=>n.name==='FactoryVents'), lamp=nodes.find(n=>n.name==='FactoryDeskLamp');
 assert(!vents.visible && lamp.texture==='yard_lamp_0');
 assert(lights.length > 2 && lights.every(n => n.alpha === 0));
 for (let i = 0; i < 20; i++) clock.advance(.04, false, false, true);
 assert(vents.visible && lamp.texture!=='yard_lamp_0');
 const first = lights.map(n => n.alpha), angle = rotor.rotation;
 const paused = [rotor.rotation,vents.texture,lamp.texture,...first];
 clock.advance(0,false,false,true);
 assert.deepEqual([rotor.rotation,vents.texture,lamp.texture,...lights.map(n=>n.alpha)], paused);
 for (let i = 0; i < 10; i++) clock.advance(.04, false, false, true);
 assert.notDeepEqual(lights.map(n => n.alpha), first);
 assert.notEqual(rotor.rotation, angle);
 clock.advance(.04, false, false, false);
 assert(lights.some(n => n.alpha > 0));
 for (let i = 0; i < 20; i++) clock.advance(.04, false, false, false);
 assert(lights.every(n => n.alpha === 0));
 const stop = rotor.rotation;
 clock.advance(.04, false, false, false);
 assert(Math.abs((rotor.rotation - stop + 360) % 360 - 42 * .04) < 1e-6);
 assert(!vents.visible && lamp.texture==='yard_lamp_0');
 assert.deepEqual([body.x, body.y, body.width, body.height], [552, 1018, 540, 452]);
 clock.reset();
 assert.equal(rotor.rotation, 0);
});

test('both banks aim through nine authored poses, recoil and reset at dawn', () => {
 const {RULE}=require(path.join(build,'game/GameConfig.js'));
 for(const facing of [-1,1]){
  const {visual,owner}=create(); visual.sync('CANNON',1,true,false,facing);
  const pivot=visual.weaponAnchor(),rest=visual.launchPoint(),battle={},body=visual.body.getChildByName('Structure');
  const masonry=body.texture;
  for(let i=0;i<9;i++){
   const angle=(i/8-.5)*Math.PI, tick=i*12;
   const shot={tower:0,tick,x:pivot.x+100*Math.cos(angle)*facing,y:pivot.y-100*Math.sin(angle)};
   const start=(tick+1)*RULE.step;
   visual.updateAttack(battle,0,[shot],start,y=>y);
   assert(descendants(owner).some(n=>n.visible && n.texture==='cannon_yaw_'+i));
   const recoil=visual.launchPoint();
   visual.updateAttack(battle,0,[],start,y=>y); assert.deepEqual(visual.launchPoint(),recoil);
   visual.updateAttack(battle,0,[],start+.2,y=>y);assert.notDeepEqual(visual.launchPoint(),recoil);
   assert.equal(body.texture,masonry);
  }
  visual.updateAttack(null,0,[],0,y=>y);assert.deepEqual(visual.launchPoint(),rest);
 }
});

test('rage furnace flames follow staffed tower anchors, freeze on pause and cool after expiry', () => {
 const { TowerRageEffects } = require(path.join(build, 'view/TowerRageEffects.js'));
 const { RAGE_VISUAL } = require(path.join(build, 'view/config/RageVisualConfig.js'));
 const { RULE } = require(path.join(build, 'game/GameConfig.js'));
 const snapshot = roots => roots.flatMap(({node}) => descendants(node))
  .map(n => [n.name, n.x, n.y, n.scaleX, n.scaleY, n.rotation, n.alpha, n.visible]);
 for (const kind of ['ARROW','STONE','SLOW']) for (const level of [1,4,8,12]) {
  const a = create();
  a.visual.sync('CANNON', level, true, false, level % 2 ? 1 : -1);
  const before = descendants(a.owner);
  const fx = new TowerRageEffects(a.world, {ready: () => true});
  const hosts = [{node:a.owner,visual:a.visual}];
  const normalPace = 3;
  const battle = {road:{pads:[{x:0,y:0}]}, tick:15, bellTicks:285, normalPace,
   tactic:{effect:'ATTACK_DAMAGE',ticks:300}, outcome:null, base:{towers:[{kind,operator:'p'}]}};
  const depth = fx.update(battle, hosts), [back,front] = depth;
  assert.equal(depth.length, 2); assert.deepEqual(descendants(a.owner), before);
  const anchor = a.visual.weaponAnchor();
  for (const layer of depth) {
   assert.equal(layer.node.x, anchor.x);
   assert.equal(layer.node.y, anchor.y);
   assert.equal(layer.node.scaleX, anchor.scale);
   assert(Math.abs(layer.node.scaleY - anchor.scale) < 1e-10);
   assert(descendants(layer.node).every(n => n.mouseEnabled === false));
  }
  assert(back.y < a.owner.y && front.y > a.owner.y);
  const rearFlames = back.node.children.filter(n => n.name.startsWith('ForgeFlame:'));
  const frontFlames = front.node.children.filter(n => n.name.startsWith('ForgeFlame:'));
  const seams = front.node.children.filter(n => n.name.startsWith('ForgeSeam:'));
  assert.equal(rearFlames.length, 2);
  assert.equal(frontFlames.length, 2);
  assert.equal(seams.length, 3);
  assert(rearFlames.every(n => n.alpha > .7 && n.scaleY > 1), 'casting burst survives a 15-step catch-up');
  assert(frontFlames.every(n => n.alpha > .7 && n.scaleY > .82));
  const still = snapshot(depth);
  assert.deepEqual(snapshot(fx.update(battle, hosts)), still);
  battle.tick += 30; battle.bellTicks -= 30;
  assert.notDeepEqual(snapshot(fx.update(battle, hosts)), still);
  assert(seams.every(n => n.alpha > .55));
  battle.base.towers[0].operator = null;
  assert.equal(fx.update(battle, hosts).length, 0);
  assert(!back.node.visible && !front.node.visible);
  battle.base.towers[0].operator = 'p';
  battle.tick += battle.bellTicks; battle.bellTicks = 0;
  assert.equal(fx.update(battle, hosts).length, 2);
  battle.tick += Math.ceil(RAGE_VISUAL.fadeSeconds / (RULE.step / normalPace)) + 1;
  assert.equal(fx.update(battle, hosts).length, 0);
  assert(!back.node.visible && !front.node.visible);
  battle.tactic.effect = 'ATTACK_SPEED'; battle.bellTicks = 300;
  assert.equal(fx.update(battle, hosts).length, 0);
  assert.equal(fx.update(null, []).length, 0);
 }
});

test('overtime steam begins at staffed tower pivots, follows battle time and releases cleanly', () => {
 const {TowerOvertimeEffects}=require(path.join(build,'view/TowerOvertimeEffects.js'));
 const {RULE}=require(path.join(build,'config/RuleConfig.js'));
 const a=create();
 a.visual.sync('CANNON',3,true);
 const effects=new TowerOvertimeEffects(a.world);
 const host={node:a.owner,visual:a.visual}, invisible={...host,node:new Sprite()};
 invisible.node.visible=false;
 const towers=[
  {kind:'ARROW',operator:'p1'}, {kind:'STONE',operator:'p2'}, {kind:'SLOW',operator:'p3'},
  {kind:'STONE',operator:null}, {kind:'SLOW',operator:'hidden'}, {kind:'ARROW',operator:'outside'}
 ];
 const battle={tick:25,bellTicks:300,normalPace:2.4,tactic:{effect:'ATTACK_SPEED',ticks:300},outcome:null,
  base:{towers},road:{pads:towers.slice(0,-1).map(()=>({x:0,y:0}))}};
 const draw=(source=battle)=>effects.update(source,[host,host,host,host,invisible,host],[1,-1,1,-1,1,-1]);
 const advance=seconds=>{
  const ticks=Math.round(seconds*battle.normalPace/RULE.step);
  battle.tick+=ticks;
  battle.bellTicks=Math.max(0,battle.bellTicks-ticks);
 };
 const anchor=a.visual.weaponAnchor();
 const nodes=draw().map(d=>d.node);
 assert.deepEqual(nodes.map(node=>node.name),['TowerOvertime:0','TowerOvertime:1','TowerOvertime:2']);
 assert(nodes.every(node=>node.x===anchor.x&&node.y===anchor.y&&!node.mouseEnabled));
 assert(draw().every(d=>d.y>a.owner.y));
 advance(.18);
 const group=nodes[0], gear=group.getChildByName('CopperGear'), steam=group.getChildByName('Steam:0');
 draw();
 assert(gear.visible&&steam.visible&&steam.x<0);
 assert(nodes[1].getChildByName('Steam:0').x>0);
 const snapshot=()=>group.children.map(node=>[node.name,node.visible,node.x,node.y,node.alpha,node.rotation]);
 const before=snapshot();
 draw();
 assert.deepEqual(snapshot(),before);
 advance(1.03);
 draw();
 assert(steam.visible&&!gear.visible);
 assert.notDeepEqual(snapshot(),before);
 assert.equal(draw().find(d=>d.node===group).node,group);
 battle.tick+=battle.bellTicks;
 battle.bellTicks=0;
 advance(.16);
 assert.equal(draw().length,3);
 assert(gear.visible&&steam.visible);
 advance(.53);
 assert.deepEqual(draw(),[]);
 assert(nodes.every(node=>!node.visible));
 assert.deepEqual(draw({...battle,bellTicks:0}),[]);
 assert.deepEqual(draw({...battle,bellTicks:300,tactic:{effect:'MULTI_TARGET',ticks:300}}),[]);
 assert.deepEqual(draw({...battle,bellTicks:300,outcome:'WIN'}),[]);
 assert.deepEqual(draw(null),[]);
});

test('gate lanterns follow map light, survive a damaged gate rebuild and clear by day', () => {
 const { owner, visual } = create();
 const lamps = () => descendants(owner).filter(n => n.name === 'GateLantern');
 const gradients = [];
 const original = { ...Laya };
 try {
  Laya.TextureFormat = { R8G8B8A8: 1 };
  Laya.Texture2D = class { setPixelsData(pixels) { gradients.push(pixels); } };
  Laya.Texture = class {};
  // 灯罩是门楼 Body 下的纯表现节点，沿用建筑测试的空绘制接口。
  Laya.Sprite = class extends Sprite {
   constructor() { super(); Object.assign(this.graphics, { drawRoundRect() {}, drawTexture() {} }); }
  };
  art.darkGround = false;
  visual.sync('GATE', 1, true);
  visual.advance(.1, true, false);
  assert.equal(lamps().length, 0);
  art.darkGround = true;
  visual.sync('GATE', 1, false);
  const pair = lamps();
  assert.equal(pair.length, 2);
  assert(pair.every(n => n.parent.name === 'Body' && !n.mouseEnabled));
  assert(pair[0].x < 0 && pair[1].x > 128);
  const halo = pair[0].getChildByName('GateLanternGlow'), start = halo.alpha;
  visual.advance(.6, true, false);
  assert(halo.alpha > start);
  visual.sync('GATE', 1, false);
  assert.equal(lamps()[0], pair[0]);
  visual.sync('GATE', 1, false, true);
  assert.equal(lamps().length, 2);
  assert.notEqual(lamps()[0], pair[0]);
  assert.equal(gradients.length, 1);
  art.darkGround = false;
  visual.sync('GATE', 1, false, true);
  assert.equal(lamps().length, 0);
 } finally {
  delete art.darkGround;
  global.Laya = original;
 }
});

test('peach swing and stream play independently, pause and reset without moving the bank', () => {
 const body=new Sprite().size(340,686), clock=new BuildingAmbient(art);
 clock.bindPeach(body);
 const nodes=descendants(body);
 assert(nodes.slice(1).every(n=>!n.mouseEnabled));
 const frame=name=>nodes.find(n=>n.name===name).texture;
 const state=()=>[frame('PeachSwing'),frame('Brook'),frame('Koi:0'),nodes.find(n=>n.name==='Koi:1').x];
 const start=state();
 clock.advance(.44,false,false);
 const moving=state();
 assert(moving.every((v,i)=>v!==start[i]));
 clock.advance(0,false,false);
 assert.deepEqual(state(),moving);
 clock.reset();
 assert.deepEqual(state(),start);
 assert.deepEqual([body.width,body.height,body.x,body.y],[340,686,0,0]);
});
