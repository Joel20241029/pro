const assert = require('node:assert/strict');
const {test} = require('node:test');
const read = name => require(process.env.DAIDAI_TEST_BUILD + '/' + name + '.js');
const {prepareTestOpening, setTestWave, grantTestHero} = read('game/TestTools');
const {GameSession} = read('game/GameSession');
const {SaveStore} = read('storage/SaveStore');
const {validateState} = read('storage/StateValidation');
const {REWIND, PAGER} = read('config/ShopConfig');
const {fieldThreat} = read('game/FieldThreat');
const {enemyPoint} = read('game/BattleRoad');
const {VILLAGE_ITEM_KEYS} = read('storage/VillageItemStorage');
const carry={type:'NIGHT',battleItem:REWIND.id};
const stock=g=>g.villageItems.backpack().items[REWIND.id]??0;

function village(day=34, hero=false) {
    const disk=new Map(), fault={};
    const port={read:key=>disk.get(key)??null, remove:key=>disk.delete(key), write(key,value) {
        disk.set(key,value);
        if(fault.after===key) throw Error('write interrupted');
    }};
    const open=()=>{ const g=new GameSession(new SaveStore(port),()=>'2026-12-16'); g.load(); return g; };
    const g=open();
    g.newVillage();
    prepareTestOpening(g.state);
    setTestWave(g.state,day);
    g.state.legacy.lastRationDate='2026-12-16';
    g.state.coins=200;
    if(hero) grantTestHero(g.state,'Hero:zhizhuo');
    g.state.selectedHeroes=hero?['Hero:zhizhuo']:[];
    return {g,open,fault};
}
function battle(hero=false) {
    const v=village(34,hero), {g}=v;
    g.buyItem(REWIND.id);g.buyItem(REWIND.id);g.command(carry);
    assert.ok(g.battle,g.error);
    return {...v,b:g.battle};
}
function spawn(b, fraction=.6, kind='enemy_raider') {
    b.spawn(kind,b.road.length*fraction,b.enemies.length+1);
    return b.enemies.at(-1);
}

test('磁带按本村守住 12 波开放，20 枚一盘，无英雄可带，快照只接受有效库存和道具',()=>{
    const {g}=village(12);
    g.buyItem(REWIND.id);
    assert.match(g.error,/12/);
    assert.equal(g.state.coins,200);
    g.command(carry);
    assert.equal(g.state.phase,'DAY');
    setTestWave(g.state,13);
    g.command(carry); assert.match(g.error,/背包里没有/);
    g.buyItem(REWIND.id); assert.equal(g.state.coins,180,g.error);
    g.command(carry); assert.ok(g.battle,g.error);
    assert.equal(g.battle.airdrop,undefined);
    const s=structuredClone(g.state);
    validateState(s);
    for(const item of [{id:REWIND.id,stock:0},{id:PAGER.id,stock:1},{id:'invalid',stock:1}]) {
        s.night.battleItem=item; assert.throws(()=>validateState(s),/战斗道具/);
    }
});

test('路口、横穿、阵亡和已抓起均不能触发，后来者不倒退，抓举打断后不会跳回原轨迹',()=>{
    const {b}=battle();
    const skipped=[spawn(b,0),spawn(b),spawn(b),spawn(b),spawn(b)];
    skipped[1].crossTicks=0;skipped[2].hp=0;skipped[3].maguochengHeld=true;skipped[4].zhaoLift={};
    assert.equal(b.battleItemReady,false); assert.equal(b.useBattleItem(),false);
    assert.equal(b.battleItemUsed,false);
    const victim=spawn(b);
    assert.ok(b.useBattleItem());
    assert.ok(skipped.every(e=>!e.rewind));
    b.enemies.splice(0,skipped.length);
    const later=spawn(b,.2);
    while(b.tick<victim.rewind.start+3)b.step();
    assert.ok(!later.rewind&&later.progress>.2*b.road.length);
    victim.maguochengHeld=true;
    b.step();assert.equal(victim.rewind,undefined);
    delete victim.maguochengHeld;
    victim.progress=10;b.step();assert.ok(victim.progress<20);
});

test('倒带沿路退 30% 或 10%，到路口停，预判与实际位置一致，保留飞行与已受伤害',()=>{
    const {b}=battle();
    for(const tower of b.base.towers) delete tower.kind;
    const normal=spawn(b), near=spawn(b,.08), boss=spawn(b,.6,'enemy_chief'), giant=spawn(b), air=spawn(b);
    giant.giant=true;air.copter='air';
    assert.ok(b.useBattleItem());assert.equal(b.rewindPhase,'windup');
    const {start,end}=normal.rewind;
    const hp=normal.hp-=3;
    b.step();
    const prediction=fieldThreat(b.road,{enemy:normal,at:enemyPoint(normal)},0,0,1);
    assert.ok(prediction.specialMotion);
    while(b.tick<end) {
        const t=b.tick;
        b.step();
        assert.ok(Math.abs(prediction.progressAt(t)-normal.progress)<1e-6);
        if(t===start)assert.equal(b.rewindPhase,'reverse');
    }
    for(const [e,f] of [[normal,.3],[near,0],[giant,.5],[air,.3],[boss,.5]])
        assert.ok(Math.abs(e.progress-b.road.length*f)<1e-6,e.kind+' '+e.progress);
    assert.equal(normal.hp,hp);assert.equal(air.copter,'air');
    assert.equal(b.rewindPhase,'release');b.step();
    assert.equal(normal.rewind,undefined);assert.ok(near.progress>0);
    while(b.rewindPhase)b.step();
    assert.equal(b.useBattleItem(),false);
});

test('倒带期间防塔继续命中，所有扣血都来自正常攻击',()=>{
    const {b}=battle();
    const target=spawn(b,.42), hits=[], initial=target.hp;
    target.roadLane=-.4;
    const hit=b.towerHit.bind(b);
    b.towerHit=(enemy,...args)=>{
        const hp=enemy.hp, result=hit(enemy,...args);
        if(enemy===target) hits.push(hp-enemy.hp);
        return result;
    };
    b.useBattleItem();
    const end=target.rewind.end;
    while(b.tick<end)b.step();
    assert.ok(hits.length);
    assert.equal(initial-target.hp,hits.reduce((a,b)=>a+b,0));
});

test('免费空投中也可倒带，空投时钟和领取不被改写',()=>{
    const {b}=battle(true), d=b.airdrop;
    while(!d.canCollect(b.tick)&&b.tick<12*d.hz)b.step();
    assert.ok(d.canCollect(b.tick));
    const start=d.start;
    spawn(b);assert.ok(b.useBattleItem());assert.equal(d.start,start);
    assert.ok(d.collect(b.tick)); assert.equal(b.useBattleItem(),false);
});

test('战斗暂停、过期回调、重开、读档和回村均不多扣磁带',()=>{
    const {g,open,b}=battle();
    spawn(b);
    g.pause('USER');assert.equal(g.useBattleItem(b),false);g.resume('USER');
    assert.ok(g.useBattleItem(b));assert.equal(g.useBattleItem(b),false);
    g.pause('CHOICE');g.abandonNight('RESTART');g.resume('CHOICE');
    spawn(g.battle);assert.equal(g.useBattleItem(b),false);assert.ok(g.useBattleItem(g.battle));
    const loaded=open();assert.equal(stock(loaded),2);assert.equal(loaded.battle.battleItemUsed,false);
    spawn(loaded.battle);assert.ok(loaded.useBattleItem(loaded.battle));
    loaded.pause('CHOICE');loaded.abandonNight();loaded.resume('CHOICE');
    assert.equal(open().state.phase,'DAY');assert.equal(stock(open()),2);
});

test('胜败及背包写入被打断后重试只扣用掉的一盘，未使用保留',()=>{
    for(const outcome of ['WIN','LOSE']) for(const mode of ['unused','used','retry']) {
        const {g,b,open,fault}=battle();
        if(mode!=='unused') {spawn(b);assert.ok(g.useBattleItem(b));}
        assert.equal(stock(g),2);
        b.outcome=outcome;
        if(outcome==='LOSE') b.gate=0;
        if(mode==='retry') fault.after=VILLAGE_ITEM_KEYS.backpack;
        g.finishBattle(b,structuredClone(g.state));
        if(mode==='retry') {
            assert.ok(g.saves.pending,g.error);
            delete fault.after;
            g.retry();
        }
        assert.ok(!g.saves.pending,g.error);
        assert.notEqual(g.state.phase,'NIGHT',g.error);
        assert.equal(stock(open()),mode==='unused'?2:1);
    }
});
