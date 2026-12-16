const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const load = file => require(path.join(process.env.DAIDAI_TEST_BUILD, file));

class Point { setTo(x, y) { Object.assign(this, { x, y }); return this; } }
class Rectangle { setTo(x,y,width,height) { Object.assign(this,{x,y,width,height});return this; } }
class Matrix { setTo(a,b,c,d,tx,ty) { Object.assign(this,{a,b,c,d,tx,ty});return this; } }
class Sprite {
    graphics = { clear() {}, drawTexture: (texture,x,y,w,h,matrix) => this.drawn = {texture,w,h,matrix} };
    addChild(n) { n.parent = this; return n; }
    pos(x,y) { this.x=x; this.y=y; return this; }
    size(w,h) { this.width=w; this.height=h; return this; }
    localToGlobal(p) { return p.setTo(p.x+this.x, p.y+this.y); }
}
class Text extends Sprite { get textWidth() { return this.text.replace(/<[^>]+>/g,'').length*26; } }
global.Laya = { Sprite, Text, Point, Matrix, Rectangle };
const { ActivityTip, activityOffer } = load('view/ActivityTip');
const { SIDE_FEATURES } = load('view/config/TacticUiConfig');
const { XUYONG_EXPRESS } = load('config/XuyongExpressConfig');
const { LAOHU521 } = load('config/Laohu521Config');
const date = '2026-12-16';
const ready = kind => ({kind, goal:1, progress:1, claimed:false});
const day = () => ({ phase:'DAY', coins:10, dailyTasks:{date,tasks:[ready('A'),ready('B')]},
    chickenStreak:{wins:7,target:7,shown:7}, xuyongExpress:{orders:3,delivered:0} });

function scene() {
    const tip = new ActivityTip({ panel(){}, get:id=>id });
    const game = { state: day(), taskDate: date, daily521Shown:()=>true, villageRevision:1 };
    const featureButtons = SIDE_FEATURES.filter(f=>f.category==='activity').map(({name},i)=>
        Object.assign(new Sprite().size(108,108).pos(602,168+i*118),{name, visible:true, mouseEnabled:true}));
    const hud = { featureButtons };
    const tick = (dt,free=true)=>tip.tick(game,hud,free,dt);
    return { tip, game, hud, tick };
}

test('activity offers require actual eligible tasks, acknowledged wins, spendable balance or orders',()=>{
    const s=day(), offer=id=>activityOffer(id,s,date,false);
    assert.equal(offer('dailyTasks').text,'有 2 项奖励可领');
    s.dailyTasks.tasks[1].claimed=true;
    assert.equal(offer('dailyTasks').text,'任务奖励可领');
    assert.equal(activityOffer('dailyTasks',s,'2026-12-17',false),undefined);
    s.dailyTasks.tasks[0].progress=0;assert(!offer('dailyTasks'));
    assert(offer('chickenStreak').claim);
    s.chickenStreak.shown=6;assert(!offer('chickenStreak'));
    s.chickenStreak.failed=true;assert(!offer('chickenStreak'));
    delete s.chickenStreak;assert(!offer('chickenStreak').claim);
    assert.equal(offer('xuyongExpress').text,'有 3 单待送');
    s.xuyongExpress.delivered=XUYONG_EXPRESS.ordersPerBonus;
    assert.equal(offer('xuyongExpress').text,'终极提成可领');
    delete s.xuyongExpress;assert(!offer('xuyongExpress'));
    s.coins=LAOHU521.price-1;assert(!offer('laohu521'));
    s.coins++;assert(offer('laohu521'));assert(!activityOffer('laohu521',s,date,true));
});

test('paper and horizontal arrow stay centered through reveal, shake, resize and exit',()=>{
    const {tip,hud,tick}=scene(),button=hud.featureButtons[0];
    tick(5);
    assert(tip.visible && !tip.mouseEnabled && !tip.tail.mouseEnabled && !tip.label.mouseEnabled);
    const positions=new Set();
    for(let frame=0;frame<167;frame++){
        if(frame===43){button.y+=8;button.x-=16;}
        tick(1/60);
        const {w,h,matrix:m}=tip.tail.drawn, x=w/2, y=h*56/64;
        assert(Math.abs(tip.y+m.b*x+m.d*y+m.ty-(button.y+button.height/2))<1e-6);
        assert(Math.abs(tip.x+m.a*x+m.c*y+m.tx-(button.x-3))<1e-6);
        assert.equal(m.d,0);
        assert.equal(tip.y+tip.paper.y+tip.paper.height/2,button.y+button.height/2);
        if(frame>=14 && frame<=30)positions.add(tip.paper.x);
    }
    assert(positions.size>8); tick(.05);assert(!tip.visible);
});

test('idle delay restarts after a blocker, rewards rotate first, cooldown and caps survive HUD changes',()=>{
    const {tip,game,tick}=scene();
    tick(4.9);tick(30,false);tick(4.9);assert(!tip.visible);tick(.11);
    assert(tip.visible);assert.equal(tip.current,'dailyTasks');
    const delay=tip.due-tip.started;assert(delay>=25 && delay<=35);
    tick(3);tick(delay-3.01);assert(!tip.visible);tick(.02);
    assert.equal(tip.current,'chickenStreak');
    const seen=[];
    for(let i=0;i<350;i++){
        const was=tip.visible;tick(1);
        if(!was && tip.visible)seen.push(tip.current);
    }
    assert.deepEqual(seen,['xuyongExpress','dailyTasks','chickenStreak']);
    game.villageRevision++;tick(5);assert(tip.visible);assert.equal(tip.current,'dailyTasks');
});

test('opening a panel retires its remaining offer until new work arrives, inaccessible buttons consume nothing',()=>{
    const {game,tip,hud,tick}=scene();
    hud.featureButtons[0].visible=false;hud.featureButtons[2].mouseEnabled=false;
    hud.featureButtons[3].visible=false;
    tick(5);assert(!tip.visible);
    hud.featureButtons[3].visible=true;tick(5);assert.equal(tip.current,'xuyongExpress');
    tip.visit('xuyongExpress',date);tick(.1,false);assert(!tip.visible);
    game.state={...game.state,xuyongExpress:{orders:2,delivered:1}};
    tick(100);assert(!tip.visible);
    game.state={...game.state,xuyongExpress:{orders:3,delivered:1}};
    tick(5);assert(tip.visible);assert.equal(tip.current,'xuyongExpress');
    tick(.1,false);assert(!tip.visible);
});
