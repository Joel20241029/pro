const { test } = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const compiled = process.env.DAIDAI_TEST_BUILD;
if (!compiled) throw new Error('Set DAIDAI_TEST_BUILD to the compiled project under Downloads');
const { ROAD_PROFILE } = require(path.join(compiled, 'config/RoadGeometry.js'));
const { GameLayout } = require(path.join(compiled, 'view/GameLayout.js'));
const { HUD, LAYOUT } = require(path.join(compiled, 'view/config/HudConfig.js'));
const { layoutVillage, VillageNavigation, towerLaunch, TOWER_VIEW, MOTION, distance } = require(path.join(compiled, 'view/VillageScene.js'));
const { VillagerMotion } = require(path.join(compiled, 'view/VillagerMotion.js'));
const { ProjectileMotion } = require(path.join(compiled, 'view/ProjectileMotion.js'));
const { createGame, applyCommand } = require(path.join(compiled, 'game/VillageRules.js'));
const { BattleSimulation } = require(path.join(compiled, 'game/BattleSimulation.js'));
const { FACTORY_PROP, HERO_COMMITTEE_PROP, HOUSE_PROP, PATROL_PROP, FACTORY_YARD, VILLAGE_BUILDING_HEIGHTS, RESIDENT_ART_SCALE } =
    require(path.join(compiled, 'view/config/VillageSceneConfig.js'));
const profiles = [
    ['small 16:9', 320, 568, 20, 568, 24, 56], ['plus 16:9', 414, 736, 20, 736, 24, 56],
    ['18:9', 360, 720, 24, 696, 28, 60], ['iPhone X', 375, 812, 44, 778, 40, 72],
    ['iPhone 13', 390, 844, 47, 810, 44, 76], ['iPhone Pro', 402, 874, 62, 840, 59, 91],
    ['iPhone Max', 430, 932, 59, 898, 56, 88], ['Android 20:9', 360, 800, 24, 776, 28, 60],
    ['Android large', 412, 915, 28, 891, 32, 64], ['long outer screen', 360, 880, 28, 856, 32, 64]
];
function layout([name,w,h,top,bottom,mt,mb]) {
    return new GameLayout({ windowWidth:w, windowHeight:h, screenTop:0, statusBarHeight:top, safeArea:{top,bottom,left:0,right:w} }, {width:88,height:32,top:mt,bottom:mb,left:w-98,right:w-10});
}
function sceneAt(l) { const scene=layoutVillage(l); return { scene, nav:new VillageNavigation(scene.props,scene.landscape,scene.bounds) }; }
function near(a,b) { assert(Math.abs(a-b)<1e-6,`${a} != ${b}`); }
for(const profile of profiles) test(`${profile[0]}: safe controls, expanded village, reachable stops and intact source proportions`, () => {
    const l=layout(profile), {scene,nav}=sceneAt(l), [name,w,h,top,bottom,mt,mb]=profile;
    near(l.height,h*720/w); near(l.safeTop,top*720/w); near(l.safeBottom,bottom*720/w);
    assert(l.resourcesY>=l.safeTop); near(l.footerTop+LAYOUT.footerHeight,l.safeBottom);
    const menuLeft=(w-98)*720/w-HUD.top.moreGamesWidth;
    assert(l.resourcesX+HUD.resource.width+HUD.top.menuGap<=menuLeft || l.resourcesY>=mb*720/w);
    assert(l.statusY>=l.resourcesY+HUD.resource.height);
    assert(l.leftControlsY>=l.statusY+HUD.top.statusHeight && l.rightControlsY>=mb*720/w);
    const oldMapTop = Math.max(top*720/w + 64, mb*720/w + 40) + 118;
    const oldFooterTop = l.safeBottom - 242;
    assert(l.footerTop-l.mapTop >= oldFooterTop-oldMapTop+82-1e-6, 'at least 82 more logical pixels are visible');
    near(l.worldY(LAYOUT.referenceTop),l.mapTop);
    near(l.worldY(LAYOUT.referenceGate + LAYOUT.referenceVillageHeight),l.footerTop);
    for(const row of HUD.night.rows) assert(l.footerTop + row.y + row.size < l.safeBottom);
    assert(l.footerTop-l.gateY>=260);
    const adultCanvas = l.personScale * 56 * RESIDENT_ART_SCALE;
    assert(adultCanvas >= 108.36 - 1e-6 && adultCanvas <= 113.4 + 1e-6);
    assert(l.safeBottom-l.safeTop>=860, 'full panel must fit safe region');
    assert.deepEqual(scene.props.filter(p=>p.id.startsWith('building:house-')).map(p=>p.id), ['building:house-a']);
    assert(!scene.props.some(p => p.id === 'building:hearth'));
    const yardY = l.worldY(964);
    assert(nav.clear({ x: 330, y: yardY }, { x: 390, y: yardY }), 'villagers can cross the former hearth site');
    const building = id => scene.props.find(p => p.id === id);
    const patrol=building(PATROL_PROP), house=building(HOUSE_PROP), committee=building(HERO_COMMITTEE_PROP), factory=building(FACTORY_PROP);
    assert(patrol.y < house.y && committee.y < factory.y, 'patrol and committee occupy the back row');
    assert(Math.abs(patrol.y - committee.y) < 8 && Math.abs(house.y - factory.y) < 8);
    assert(Math.max(patrol.footprint.right, house.footprint.right) < 300);
    assert(Math.min(committee.footprint.left, factory.footprint.left) > 440);
    for (const [back, front] of [[patrol,house],[committee,factory]])
        assert(front.y - VILLAGE_BUILDING_HEIGHTS[front.id] * front.visualScale > back.y,
            'the lower roof leaves a visible gap from the house above');
    const { PATROL } = require(path.join(compiled, 'config/PatrolConfig.js'));
    near(patrol.x, PATROL.spin.house.x); near(patrol.y, l.worldY(PATROL.spin.house.y));
    assert(scene.stops.nightRest.every(at => {
        const y = l.referenceY(at.y);
        return Math.abs(at.x - PATROL.spin.center.x) > PATROL.spin.shoulder + 34
            || y < PATROL.spin.center.y - 42 || y > PATROL.spin.center.y + 38;
    }), 'night residents stay clear of the pair and the pull area');
    const patrolBase={x:patrol.x,y:patrol.y};
    assert(!nav.walkable(patrolBase));
    for(const [key,stops] of Object.entries(scene.stops)) for(const p of stops) {
        assert(nav.walkable(p),`${name}:${key} ${JSON.stringify(p)}`);
        let at=scene.stops.homes[0];
        for(const end of nav.route(at,p)) { assert(nav.clear(at,end)); at=end; }
        near(distance(at,p),0);
    }
    near(scene.stops.factoryDoor[0].x, FACTORY_YARD.doorX);
    near(scene.stops.factoryDoor[0].y - factory.y, FACTORY_YARD.doorClearance);
    assert.deepEqual(TOWER_VIEW.facing, [1, -1, 1, -1, -1, 1], `${name}: three towers on each bank`);
    assert.equal(scene.pads.length, 6);
    assert(scene.pads[0].y < scene.pads[3].y && scene.pads[3].y < scene.pads[2].y && scene.pads[2].y < scene.pads[4].y);
    assert(scene.pads[1].y < scene.pads[3].y);
    const gateHealthTop = l.gateY + HUD.gate.barTop - HUD.gate.height - 5;
    const sixthTowerLabelBottom = scene.pads[5].y + HUD.tower.top + HUD.tower.occupiedHeight;
    assert(sixthTowerLabelBottom < gateHealthTop, `${name}: 塔位六连同驻守标签应在城门血量上方`);
    for (const [i, pad] of scene.pads.entries()) {
        const { footprint } = scene.props.find(p => p.id === `tower:${i}`);
        const road = ROAD_PROFILE.filter(([y]) => y >= l.referenceY(footprint.top) - 4 && y <= l.referenceY(footprint.bottom) + 4);
        assert(road.length > 0);
        const clearance = Math.min(...road.map(([, left, right]) => TOWER_VIEW.facing[i] > 0 ? left - footprint.right : footprint.left - right));
        assert(clearance >= 10, `${name}: tower ${i + 1} leaves ${clearance} px of grass`);
        const tapY = pad.y - HUD.towerBuildHint.centerAbovePad;
        const hit = scene.pads.map((target, index) => ({ target, index })).filter(({ target }) =>
            Math.abs(pad.x - target.x) < HUD.tower.hitWidth / 2 &&
            tapY >= target.y + HUD.tower.hitY && tapY <= target.y + HUD.tower.hitY + HUD.towerBuildHint.hitHeight);
        assert.deepEqual(hit.map(({ index }) => index), [i], `${name}: tower ${i + 1} has an ambiguous center tap`);
    }
    for(let i=0;i<scene.pads.length;i++) for(const kind of ['ARROW','STONE','SLOW']) {
        const start=towerLaunch(i,kind,scene.pads), tower=scene.props.find(p=>p.id===`tower:${i}`);
        near(tower.y,scene.pads[i].y+(TOWER_VIEW.top+TOWER_VIEW.size*15/16)*scene.towerScale);
        near(start.y,scene.pads[i].y+TOWER_VIEW.top+TOWER_VIEW.muzzle.y*TOWER_VIEW.size/128);
    }
    const state=createGame(7); state.people.forEach(p=>p.job='WAITING');
    while(state.people.length<20) state.people.push({...state.people[state.people.length%6],id:`1:${state.people.length+1}`});
    state.people.slice(0,6).forEach(p=>p.job='SEWING');
    const before=JSON.stringify(state), motion=new VillagerMotion(nav,scene.stops);
    motion.sync(state,state.towers);
    for(let i=0;i<2400;i++) { motion.update(.05); for(const p of motion.visiblePeople) assert(nav.walkable(motion.get(p.id))); }
    assert.equal(JSON.stringify(state),before);
});
test('missing safeArea uses reported status bar; screenTop removes already excluded status pixels; empty menu adds no phantom inset', () => {
    const menu={top:0,bottom:0,left:0,right:0,width:0,height:0};
    let l=new GameLayout({windowWidth:360,windowHeight:800,screenTop:0,statusBarHeight:24},menu);
    near(l.safeTop,48); near(l.safeBottom,1600); near(l.resourcesY,48+HUD.top.menuGap);
    l=new GameLayout({windowWidth:360,windowHeight:776,screenTop:24,statusBarHeight:24,safeArea:{top:24,bottom:776,left:0,right:360}}, {top:28,bottom:60,left:262,right:350,width:88,height:32});
    near(l.safeTop,0); near(l.safeBottom,1504); near(l.resourcesY, Math.max(HUD.top.menuGap, (28+60-2*24)*2/2-HUD.resource.height/2));
    const wide = new GameLayout({windowWidth:320,windowHeight:568,statusBarHeight:20}, {left:187,right:310,width:123,height:32,top:24,bottom:56});
    near(wide.resourcesY,56*720/320+HUD.top.menuGap);
});
test('iPhone 12 window without screenTop keeps layout, village stops and controls inside the visible window', () => {
    const menu={top:51,bottom:83,left:292,right:380,width:88,height:32};
    for(const safeArea of [{top:47,bottom:810,left:0,right:390},undefined]) {
        const metrics={windowWidth:390,windowHeight:844,statusBarHeight:47,safeArea};
        const l=new GameLayout(metrics,menu);
        for(const [key,value] of Object.entries(l)) assert(Number.isFinite(value),`invalid layout ${key}: ${value}`);
        assert.deepEqual(l,new GameLayout({...metrics,screenTop:0},menu));
        assert(l.rightControlsY>=menu.bottom*720/390-1e-6); near(l.footerTop+LAYOUT.footerHeight,l.safeBottom);
        const {scene,nav}=sceneAt(l);
        for(const [key,stops] of Object.entries(scene.stops)) for(const point of stops) {
            assert(Number.isFinite(point.x) && Number.isFinite(point.y),`invalid ${key} stop`);
            assert(nav.walkable(point),`${key} stop must remain walkable`);
            assert(point.y>=0 && point.y<=l.height,`${key} stop must remain visible`);
        }
    }
});
test('resizing during a ceremony preserves its timer, partner positions, live battle and save data', () => {
    let current=layout(profiles[4]), data=sceneAt(current);
    const s=createGame(17), m=new VillagerMotion(data.nav,data.scene.stops); m.sync(s,s.towers);
    applyCommand(s,{type:'FAMILY',a:s.people[4].id,b:s.people[5].id}); m.sync(s,s.towers);
    for(let i=0;i<3000 && m.get(s.people[4].id).heartElapsed===null;i++) m.update(.05);
    assert.notEqual(m.get(s.people[4].id).heartElapsed,null); m.update(.1);
    const heart=m.get(s.people[4].id).heartElapsed, state=JSON.stringify(s);
    for(const profile of [profiles[0],profiles[9],profiles[4]]) {
        const next=layout(profile), fresh=sceneAt(next);
        m.relayout(fresh.nav,fresh.scene.stops,p=>({x:p.x,y:next.worldY(current.referenceY(p.y))}));
        near(m.get(s.people[4].id).heartElapsed,heart);
        for(const p of s.people) assert(fresh.nav.walkable(m.get(p.id)));
        near(distance(m.get(s.people[4].id),fresh.scene.stops.wedding[0]),0);
        current=next; data=fresh;
    }
    assert.equal(JSON.stringify(s),state); for(let i=0;i<100;i++)m.update(.05);
    assert.equal(m.get(s.people[4].id).heartElapsed,null);
    applyCommand(s,{type:'NIGHT'}); const battle=new BattleSimulation(s); m.sync(s,battle.base.towers);
    for(let i=0;i<40;i++)m.update(.05);
    const live=JSON.stringify(battle), before=JSON.stringify(s), next=layout(profiles[0]), fresh=sceneAt(next);
    m.relayout(fresh.nav,fresh.scene.stops,p=>({x:p.x,y:next.worldY(current.referenceY(p.y))}));
    for(let i=0;i<2500;i++) {m.update(.05);for(const p of s.people)assert(fresh.nav.walkable(m.get(p.id)));}
    for(const t of battle.base.towers)if(t.operator)assert(m.get(t.operator).insideTower);
    assert.equal(JSON.stringify(battle),live);assert.equal(JSON.stringify(s),before);
});
test('projectiles use resized muzzle and enemy body, preserve age and leave exact battle results untouched', () => {
    const s=createGame(7);applyCommand(s,{type:'NIGHT'}); const b=new BattleSimulation(s), m=new ProjectileMotion();
    for(const profile of [profiles[0],profiles[4],profiles[9]]) for(let tower=0;tower<4;tower++)for(const kind of ['ARROW','STONE','SLOW']) {
        const l=layout(profile),{scene}=sceneAt(l),shot={tower,kind,x:360,y:500,tick:0};
        b.tick=1;b.shots=[shot];m.update(b,l,scene.pads);
        const p=m.poses.find(p=>p.shot===shot),from=towerLaunch(tower,kind,scene.pads);
        near(p.x,from.x);near(p.y,from.y);
        if(kind==='ARROW')near(p.rotation,Math.atan2(l.worldY(shot.y)-20-from.y,shot.x-from.x)*180/Math.PI);
        b.tick=9;m.update(b,l,scene.pads);
        if(kind==='STONE'){near(p.x,shot.x);near(p.y,l.worldY(shot.y)-20);}
    }
    const a=new BattleSimulation(s), c=new BattleSimulation(s), l=layout(profiles[9]), {scene}=sceneAt(l);
    while(!a.outcome && a.tick<6000){a.step();c.step();m.update(a,l,scene.pads);}
    assert.equal(JSON.stringify(a),JSON.stringify(c));
});
test('in-flight native muzzle offset survives recoil and paused screen resize', () => {
    const before=layout(profiles[0]),after=layout(profiles[4]),first=layoutVillage(before),next=layoutVillage(after);
    const s=createGame(7);applyCommand(s,{type:'NIGHT'});const b=new BattleSimulation(s),m=new ProjectileMotion();
    const shot={tower:0,kind:'STONE',x:360,y:500,tick:0};b.shots=[shot];b.tick=1;
    const offset={x:17,y:-53};let calls=0;
    m.update(b,before,first.pads,index=>{calls++;return{x:first.pads[index].x+offset.x,y:first.pads[index].y+offset.y};});
    b.tick=3;m.update(b,before,first.pads,()=>{throw new Error('must not re-read a moving weapon');});
    const p=m.poses[0],age=b.tick;
    m.update(b,after,next.pads,()=>{throw new Error('paused resize must not resample recoil');});
    assert.equal(calls,1);assert.equal(b.tick,age);near(p.from.x,next.pads[0].x+offset.x);near(p.from.y,next.pads[0].y+offset.y);
});
test('crowded villages keep babies stationary across layout changes', () => {
    const s=createGame(11);
    while(s.people.length<20){const i=s.people.length;s.people.push({...s.people[0],id:`1:${i+1}`,adult:false,growth:0,job:'WAITING'});}
    let current=layout(profiles[0]),data=sceneAt(current),m=new VillagerMotion(data.nav,data.scene.stops);m.sync(s,s.towers);
    for(const profile of [profiles[9],profiles[4],profiles[0]]) {
        const next=layout(profile),fresh=sceneAt(next);
        m.relayout(fresh.nav,fresh.scene.stops,p=>({x:p.x,y:next.worldY(current.referenceY(p.y))}));
        const babies=s.people.filter(p=>!p.adult).map(p=>({...m.get(p.id)}));
        for(let i=0;i<1500;i++){m.update(.05);for(const p of s.people)assert(fresh.nav.walkable(m.get(p.id)));}
        babies.forEach(p=>near(distance(p,m.get(p.id)),0));
        current=next;
    }
});
test('layout resize without screenTop preserves the visible popup and updates the open-data touch viewport without authorization', () => {
    global.Laya={Sprite:class{},OpenDataContextView:class{},Texture2D:class{}};
    const {GameView}=require(path.join(compiled,'view/GameView.js'));
    const {GamePanels}=require(path.join(compiled,'view/GamePanels.js'));
    const {VillageWorld}=require(path.join(compiled,'view/VillageWorld.js'));
    const old=layout(profiles[4]),data=sceneAt(old),game=createGame(7),motion=new VillagerMotion(data.nav,data.scene.stops);motion.sync(game,game.towers);
    let viewportUpdates=0,refreshes=0,clears=0; const ranking={updateViewPort(){viewportUpdates++;}};
    const box={width:668,height:860,y:0,pos(x,y){this.x=x;this.y=y;},scale(){},getChildByName(name){assert.equal(name,'FriendRankingCanvas');return ranking;}};
    const overlay={numChildren:1,graphics:{clear(){clears++;},drawRect(){}},size(){},getChildAt(){return box;}};
    const view=Object.create(GameView.prototype), w={windowWidth:360,windowHeight:880,statusBarHeight:28,safeArea:{top:28,bottom:856,left:0,right:360}}, menu={width:88,height:32,top:32,bottom:64,left:262,right:350};
    const village=Object.create(VillageWorld.prototype); Object.assign(village,{layout:old,scene:data.scene,motion,heroVisuals:{stroll:{relayout(){}}},deliveryVisuals:{stroll:{relayout(){}}},songLeiVisuals:{stroll:{relayout(){}}}, zhaoVisuals:{stroll:{relayout(){}}}, ernanVisuals:{stroll:{relayout(){}}}, zhaiyiVisuals:{stroll:{relayout(){}}},props:data.scene.props.map(p=>({...p,node:{pos(){}}}))});
    const panels=new GamePanels(game,{}, {}, {},overlay,old,()=>{},{});
    Object.assign(view,{layout:old,village,panels,platform:{window:w,menu},root:{size(){}},overlay,tip:{pos(){}},refresh(preserve){assert.equal(preserve,true);refreshes++;}});
    const before=JSON.stringify(game);view.resize();assert.equal(view.overlay,overlay);assert.equal(view.overlay.getChildAt(0),box);assert.equal(viewportUpdates,1);
    assert(Number.isFinite(box.y));assert(box.y>=view.layout.safeTop);assert(box.y+box.height<=view.layout.safeBottom);
    near(box.y,view.layout.safeTop+(view.layout.safeBottom-view.layout.safeTop-box.height)/2);view.resize();assert.equal(refreshes,1);assert.equal(clears,1);assert.equal(JSON.stringify(game),before);
});
test('approved right-bank tower positions and friendship sign follow the current tower and scene', () => {
    global.Laya = { Sprite: class {}, OpenDataContextView: class {}, Texture2D: class {} };
    const l = layout(profiles[4]), scene = layoutVillage(l);
    near(scene.pads[3].x, 395.661); near(scene.pads[3].y, l.worldY(490));
    near(scene.pads[4].x, 549.907); near(scene.pads[4].y, l.worldY(638));
    const { VillageWorld } = require(path.join(compiled, 'view/VillageWorld.js'));
    const state = createGame(7), sign = scene.friendshipSign.prop;
    const item = { id: sign.id, y: sign.y, node: { pos(x, y) { this.x = x; this.y = y; } } };
    const world = Object.assign(Object.create(VillageWorld.prototype), { game: { state }, scene, props: [item] });
    for (const [kind, night, x, y] of [
        ['STONE', false, 575, 499], ['STONE', true, 575, 477],
        ['ARROW', false, 575, 477], ['SLOW', false, 575, 477], [null, false, 575, 499]
    ]) {
        state.towers[4].kind = kind;
        world.backgroundKey = night ? 'night' : 'day';
        world.drawScenery(night);
        near(sign.x, x); near(sign.y, l.worldY(y));
        near(item.node.x, sign.x); near(item.node.y, sign.y); near(item.y, sign.y);
    }
});
