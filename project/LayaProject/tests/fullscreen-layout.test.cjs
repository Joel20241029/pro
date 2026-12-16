const { test } = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const compiled = process.env.DAIDAI_TEST_BUILD;
if (!compiled) throw new Error('Set DAIDAI_TEST_BUILD to the compiled project under Downloads');
const { ROAD_PROFILE } = require(path.join(compiled, 'config/RoadGeometry.js'));
const { GameLayout } = require(path.join(compiled, 'view/GameLayout.js'));
const { HUD, LAYOUT } = require(path.join(compiled, 'view/config/HudConfig.js'));
const { layoutVillage, VillageNavigation, towerLaunch, TOWER_VIEW, MOTION, distance } = require(path.join(compiled, 'view/VillageScene.js'));
const { HeroStroll } = require(path.join(compiled, 'view/HeroStroll.js'));
const { ProjectileMotion, PROJECTILE_STYLE } = require(path.join(compiled, 'view/ProjectileMotion.js'));
const { RULE } = require(path.join(compiled, 'config/RuleConfig.js'));
const { createGame, applyCommand } = require(path.join(compiled, 'game/VillageRules.js'));
const { BattleSimulation } = require(path.join(compiled, 'game/BattleSimulation.js'));
const { shoulderRoad } = require(path.join(compiled, 'game/BattleRoad.js'));
const { GARDEN } =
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
    assert(l.safeBottom-l.safeTop>=860, 'full panel must fit safe region');
    assert.deepEqual(scene.props.filter(p=>p.id.startsWith('building:')).map(p=>p.id), ['building:gate']);
    assert(!scene.props.some(p => p.id === 'building:hearth'));
    const yardY = l.worldY(964);
    assert(nav.clear({ x: 330, y: yardY }, { x: 390, y: yardY }), 'heroes can cross the former hearth site');
    const building = id => scene.props.find(p => p.id === id);
    assert(!building('building:patrol'));
    const patrol=scene.legacyBooth;
    assert.deepEqual(scene.yardDecor.map(p=>p.frame), GARDEN.pieces.map(p=>p.frame));
    for (const part of scene.yardDecor) {
        const half=part.width * part.displayScale / 2;
        assert(part.y < l.footerTop && part.y - part.height * part.displayScale > l.gateY, part.id);
        assert(part.west ? part.x + half <= GARDEN.pathLeft : part.x - half >= GARDEN.pathRight, part.id);
    }
    const { PATROL } = require(path.join(compiled, 'config/PatrolConfig.js'));
    near(patrol.x, PATROL.spin.house.x); near(patrol.y, l.worldY(PATROL.spin.house.y));
    const patrolBase={x:patrol.x,y:patrol.y};
    assert(nav.walkable(patrolBase));
    assert(!nav.walkable({x:360, y:l.gateY}));
    assert(!nav.clear({x:360, y:yardY},{x:360, y:l.gateY - 60}));
    assert.deepEqual(TOWER_VIEW.facing.slice(0, scene.pads.length), [1, -1, 1, -1, -1, 1], `${name}: three towers on each bank`);
    assert.equal(scene.pads.length, 6);
    assert(scene.pads[0].y < scene.pads[3].y && scene.pads[3].y < scene.pads[2].y && scene.pads[2].y < scene.pads[4].y);
    assert(scene.pads[1].y < scene.pads[3].y);
    const gateHealthTop = l.gateY + HUD.gate.barTop - HUD.gate.height - 5;
    const sixthTowerLabelBottom = scene.pads[5].y + HUD.tower.top + HUD.tower.plateHeight;
    assert(sixthTowerLabelBottom < gateHealthTop, `${name}: 塔位六连同弹种铭牌应在城门血量上方`);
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
});
test('all sixteen heroes continue to stroll inside the garden after resizing', () => {
    const {centeredSixTowerRoad} = require(path.join(compiled,'game/BattleRoad.js'));
    const group = Array.from({length: 16},()=>new HeroStroll([{x:355,y:982},{x:272,y:900}]));
    let old;
    for (const profile of profiles) {
        const screen = layout(profile);
        screen.battlePerspective = true;
        const scene = layoutVillage(screen, centeredSixTowerRoad);
        const nav = new VillageNavigation(scene.props, scene.landscape, scene.bounds);
        for (const hero of group) {
            if (old) hero.relayout(old,screen,nav);
            hero.settle(screen,nav,group);
        }
        old = screen;
        const moved = new Set();
        const start = group.map(hero=>({...hero.position(screen)}));
        for (let i=0;i<550;i++) for(const hero of group) {
            hero.settle(screen,nav,group);
            hero.advance(.1,screen,nav,group);
            const p = hero.position(screen);
            assert(nav.walkable(p),profile[0]);
            assert(p.y > screen.gateY, profile[0]);
            assert(p.x >= GARDEN.pathLeft && p.x <= GARDEN.pathRight);
            if (distance(start[group.indexOf(hero)], p) > 10) moved.add(hero);
        }
        assert.equal(moved.size, group.length, profile[0]);
    }
});

test('old patrol departure uses the preserved garden coordinates and rejoins unshifted gathering coordinates', () => {
    const { PATROL } = require(path.join(compiled, 'config/PatrolConfig.js'));
    const { patrolGroundPosition } = require(path.join(compiled, 'view/PatrolThrowCue.js'));
    const { house,houseExit,center,shoulder }=PATROL.spin;
    for (const profile of profiles) {
        const viewport=layout(profile), scene=layoutVillage(viewport,shoulderRoad);
        const booth=scene.legacyBooth;
        assert(!scene.props.some(p=>p.id==='building:patrol'));
        const departure=patrolGroundPosition(viewport,house,booth), exit=patrolGroundPosition(viewport,houseExit,booth);
        near(departure.x,booth.x); near(departure.y,booth.y);
        near(exit.x-departure.x,houseExit.x-house.x);
        const assembly={x:center.x-shoulder,y:center.y};
        near(distance(patrolGroundPosition(viewport,assembly,booth),patrolGroundPosition(viewport,assembly)),0);
        const beforeAssembly={x:assembly.x-.001,y:assembly.y};
        assert(distance(patrolGroundPosition(viewport,beforeAssembly,booth),patrolGroundPosition(viewport,assembly))<.003);
    }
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
test('iPhone 12 window without screenTop keeps layout, garden decor and controls inside the visible window', () => {
    const menu={top:51,bottom:83,left:292,right:380,width:88,height:32};
    for(const safeArea of [{top:47,bottom:810,left:0,right:390},undefined]) {
        const metrics={windowWidth:390,windowHeight:844,statusBarHeight:47,safeArea};
        const l=new GameLayout(metrics,menu);
        const {battlePerspective: _perspective,...coordinates}=l;
        for(const [key,value] of Object.entries(coordinates)) assert(Number.isFinite(value),`invalid layout ${key}: ${value}`);
        assert.deepEqual(l,new GameLayout({...metrics,screenTop:0},menu));
        assert(l.rightControlsY>=menu.bottom*720/390-1e-6); near(l.footerTop+LAYOUT.footerHeight,l.safeBottom);
        const {scene,nav}=sceneAt(l);
        for (const point of scene.yardDecor) {
            assert(Number.isFinite(point.x) && Number.isFinite(point.y),point.id);
            assert(point.y >= 0 && point.y <= l.height,point.id);
        }
        assert(!nav.walkable({x: 360, y: l.gateY}));
    }
});
test('projectiles use resized muzzle and enemy body, preserve age and leave exact battle results untouched', () => {
    const s=createGame(7);applyCommand(s,{type:'NIGHT'}); const b=new BattleSimulation(s), m=new ProjectileMotion();
    for(const profile of [profiles[0],profiles[4],profiles[9]]) for(let tower=0;tower<4;tower++)for(const kind of ['ARROW','STONE','SLOW']) {
        const l=layout(profile),{scene}=sceneAt(l),shot={tower,kind,x:360,y:500,tick:0};
        b.tick=1;b.shots=[shot];m.update(b,l,scene.pads);
        const p=m.poses.find(p=>p.shot===shot),from=towerLaunch(tower,kind,scene.pads);
        near(p.x,from.x);near(p.y,from.y);
        if(kind==='ARROW')near(p.rotation,Math.atan2(l.worldY(shot.y)-20-from.y,shot.x-from.x)*180/Math.PI);
        b.tick=1+Math.ceil(PROJECTILE_STYLE[kind].flight/RULE.step);m.update(b,l,scene.pads);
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
test('layout resize without screenTop preserves the visible popup and updates the open-data touch viewport without authorization', () => {
    global.Laya={Sprite:class{},OpenDataContextView:class{},Texture2D:class{}};
    const {GameView}=require(path.join(compiled,'view/GameView.js'));
    const {GamePanels}=require(path.join(compiled,'view/GamePanels.js'));
    const {VillageWorld}=require(path.join(compiled,'view/VillageWorld.js'));
    const old=layout(profiles[4]),data=sceneAt(old),game=createGame(7);
    let viewportUpdates=0,refreshes=0,clears=0; const ranking={updateViewPort(){viewportUpdates++;}};
    const box={width:668,height:860,y:0,pos(x,y){this.x=x;this.y=y;},scale(){},getChildByName(name){assert.equal(name,'FriendRankingCanvas');return ranking;}};
    const overlay={numChildren:1,graphics:{clear(){clears++;},drawRect(){}},size(){},getChildAt(){return box;}};
    const view=Object.create(GameView.prototype), w={windowWidth:360,windowHeight:880,statusBarHeight:28,safeArea:{top:28,bottom:856,left:0,right:360}}, menu={width:88,height:32,top:32,bottom:64,left:262,right:350};
    view.finalImpactInput = { hitArea: {} };
    const village=Object.create(VillageWorld.prototype); Object.assign(village,{layout:old,scene:data.scene,yardDecor:[],walkers:[{stroll:{relayout(){}}}],heroVisuals:{stroll:{relayout(){}}},deliveryVisuals:{stroll:{relayout(){}}},songLeiVisuals:{stroll:{relayout(){}}}, zhaoVisuals:{stroll:{relayout(){}}}, ernanVisuals:{stroll:{relayout(){}}}, zhaiyiVisuals:{stroll:{relayout(){}}}, erbaiVisuals:{stroll:{relayout(){}}}, xuchaoVisuals:{stroll:{relayout(){}}}, longlongVisuals:{stroll:{relayout(){}}}, zhouboVisuals:{stroll:{relayout(){}}}, mingboVisuals:{stroll:{relayout(){}}},maguochengVisuals:{stroll:{relayout(){}}}, caodazhuangVisuals:{stroll:{relayout(){}}}, mengzhaoyiVisuals:{stroll:{relayout(){}}},handaVisuals:{stroll:{relayout(){}}},props:data.scene.props.map(p=>({...p,node:{pos(){},getChildByName(){return null;}}}))});
    const panels=new GamePanels(game,{}, {}, {},overlay,old,()=>{},{});
    Object.assign(view,{layout:old,village,panels,platform:{window:w,menu},root:{size(){}},overlay,tip:{pos(){}},refresh(preserve){assert.equal(preserve,true);refreshes++;}});
    const before=JSON.stringify(game);view.resize();assert.equal(view.overlay,overlay);assert.equal(view.overlay.getChildAt(0),box);assert.equal(viewportUpdates,1);
    assert(Number.isFinite(box.y));assert(box.y>=view.layout.safeTop);assert(box.y+box.height<=view.layout.safeBottom);
    near(box.y,view.layout.safeTop+(view.layout.safeBottom-view.layout.safeTop-box.height)/2);view.resize();assert.equal(refreshes,1);assert.equal(clears,1);assert.equal(JSON.stringify(game),before);
});
test('keep legacy right-bank positions and raise the spring gate-side tower without changing combat coordinates', () => {
    const { springRoad } = require(path.join(compiled, 'game/BattleRoad.js'));
    const { HUD } = require(path.join(compiled, 'view/config/HudConfig.js'));
    const l = layout(profiles[4]), legacy = layoutVillage(l);
    near(legacy.pads[3].x, 395.661); near(legacy.pads[3].y, l.worldY(490));
    near(legacy.pads[4].x, 549.907); near(legacy.pads[4].y, l.worldY(638));
    for (const profile of profiles) {
        const viewport = layout(profile), scene = layoutVillage(viewport, springRoad);
        near(scene.pads[5].y, viewport.worldY(662));
        near(scene.pads[5].x, springRoad.pads[5].x);
        const gateHpTop = viewport.gateY + HUD.gate.barTop - HUD.gate.height - 5;
        const towerFoot = scene.props.find(p => p.id === 'tower:5').y;
        assert(gateHpTop - towerFoot >= 28, 'gate health needs room above the gate');
        assert(scene.pads[5].x - scene.pads[2].x >= 100, 'lower left towers need distinct footprints');
        assert.equal(springRoad.pads[5].y, 698);
        assert.equal(scene.props.filter(p => p.id.startsWith("wall:")).length, 2);
        assert(scene.props.every(p => !p.id.endsWith("-sign")));
    }
});
