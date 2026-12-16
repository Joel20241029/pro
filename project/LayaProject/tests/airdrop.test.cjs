const assert = require('node:assert/strict');
const {test} = require('node:test');
const read = name => require(process.env.DAIDAI_TEST_BUILD + '/' + name + '.js');
const {createGame, applyCommand} = read('game/VillageRules');
const {prepareTestOpening, setTestWave, grantTestHero} = read('game/TestTools');
const {GameSession} = read('game/GameSession');
const {BattleSimulation} = read('game/BattleSimulation');
const {SaveStore} = read('storage/SaveStore');
const {validateState} = read('storage/StateValidation');
const {AIRDROP: C} = read('config/AirdropConfig');
const {boostedHeroDamage} = read('game/HeroDance');
const {HERO_CARD_ROSTER} = read('config/HeroCardConfig');
const {Airdrop} = read('game/Airdrop');
const {PAGER} = read('config/ShopConfig');

function night(day=34, heroes=['Hero:zhizhuo']) {
    const s=createGame(42);
    prepareTestOpening(s);
    setTestWave(s, day);
    heroes.forEach(id=>grantTestHero(s,id));
    s.selectedHeroes=heroes;
    s.legacy.lastRationDate='2026-12-15';
    applyCommand(s,{type:'NIGHT'});
    validateState(s);
    return s;
}
test('空投从第七波有英雄的守村开放，已开战快照不补发，未知规则拒绝',()=>{
    assert.equal(night(6).night.airdropRule,undefined);
    assert.equal(night(7,[]).night.airdropRule,undefined);
    const s=night(7);
    assert.equal(s.night.airdropRule,C.rule);
    delete s.night.airdropRule;
    validateState(s);
    assert.equal(new BattleSimulation(s).airdrop,undefined);
    s.night.airdropRule='unsupported';
    assert.throws(()=>validateState(s),/空投/);
});

test('免费箱每场只发一次，同波重来按原时点与奖励，漏接也不补发',()=>{
    const s=night(), seed=structuredClone(s.rng);
    const a=new BattleSimulation(s).airdrop,b=new BattleSimulation(s).airdrop;
    let count=0;
    for(let i=0;i<a.hz*800;i++) {
        a.advance(i);b.advance(i);
        if(i!==a.start) continue;
        assert.equal(b.start,i);
        assert.equal(a.fromRight,b.fromRight);
        assert.equal(a.supply,b.supply);
        assert.equal(i,Math.round(8*a.hz));
        assert.equal(a.collect(i),false);
        assert.equal(a.collect(i+Math.round(2*a.hz)),true);
        count++;
    }
    assert.equal(count,1);
    assert.equal(b.start,a.start);
    assert.deepEqual(s.rng,seed);
});

test('释放前不可领，触地前最后一步仍可领，重复点击和落地后均无效',()=>{
    let drop=new Airdrop(night(), 1);
    drop.advance(160);
    assert.equal(drop.canCollect(187),false);
    assert.equal(drop.canCollect(188),true);
    assert.equal(drop.canCollect(264),false);
    assert.equal(drop.collect(264),false);
    drop.advance(600);
    assert.equal(drop.start,160);
    drop=new Airdrop(night(),1);
    drop.advance(600);
    assert.equal(drop.collect(703),true);
    assert.equal(drop.collect(703),false);
    assert.equal(drop.active(drop.activeFrom-1),false);
    assert.equal(drop.active(drop.activeFrom),true);
    assert.equal(drop.active(drop.until-1),true);
    assert.equal(drop.active(drop.until),false);
});

test('四种补给精确覆盖 30/30/25/15 桶，保留光环、图腾与原有增益',()=>{
    const state=night(), counts=C.supplies.map(()=>0);
    for(let i=0;i<100;i++){
        const a=new Airdrop(state,1);
        a.rng.range=n=>n===100?i:0;
        a.advance(200+i*500);
        const idx=C.supplies.indexOf(a.supply);counts[idx]++;
        assert.ok(a.collect(a.start+40));
        const base={damage:1.2,attackSpeed:1.5,totemDamageScale:1.25,range:1,enemySlow:0};
        const b=a.at(a.activeFrom,base);
        assert.equal(b.attackSpeed,1.5*(100+a.supply.speed)/100);
        assert.equal(boostedHeroDamage(100,b),150*(100+a.supply.damage)/100);
        assert.equal(a.at(a.until,base),base);
        assert.equal(a.until-a.activeFrom,20*(idx===3?10:8));
    }
    assert.deepEqual(counts,[30,30,25,15]);
});

test('每名英雄、徐超召唤物与韩达分身共享强化，连续步不累乘且到期还原',()=>{
    for (const {actorId} of HERO_CARD_ROSTER){
        const b=new BattleSimulation(night(34,[actorId])), d=b.airdrop;
        const actor=b.scheduler.members[0].actor;
        const units=[actor];
        if (b.xuchao) units.push(b.xuchao.summonFieldActor);
        const speeds=units.map(a=>a.fieldSpeed);
        d.effect=C.supplies[3]; d.activeFrom=0;d.until=2;
        for(let i=0;i<2;i++){
            b.step();
            units.forEach((a,j)=>{
                assert.ok(Math.abs(a.fieldSpeed-speeds[j]*1.4)<1e-6,actorId);
                assert.equal(boostedHeroDamage(100,a.teamBoost.at(i)),140,actorId);
                assert.equal(a.teamBoost.at(i).attackSpeed,1.4,actorId);
            });
        }
        if(b.handa){
            const pawn={position:{x:360,y:450},ready:0};
            b.handa.start(pawn,{enemy:{hp:200,seq:1},at:{x:360,y:452}},{x:360,y:452},1,true);
            assert.equal(pawn.attack.damage,Math.floor(b.handa.copyDamage*140/100));
        }
        b.step();
        units.forEach((a,j)=>{assert.equal(a.fieldSpeed,speeds[j]);assert.equal(a.teamBoost.at(2).airdrop,undefined)});
    }
});

test('首次空投慢放，暂停不领不走时，点中记入引导，读档从战前重演',()=>{
    const s=night(18);
    const disk=new Map(),port={read:k=>disk.get(k)??null,write:(k,v)=>disk.set(k,v)};
    const save=new SaveStore(port);save.inspect();save.prepare(s,'NORMAL',true);save.commit();
    const load=()=>{const g=new GameSession(new SaveStore(port),()=>s.legacy.lastRationDate);g.load();return g};
    const g=load(),b=g.battle,d=b.airdrop;
    while(b.tick<Math.round(11*d.hz)) b.step();
    assert.ok(g.teachingAirdrop);
    assert.equal(g.battleSpeed,b.normalPace*C.guideSpeed);
    const t=b.tick;
    g.pause('USER');g.update(.2);assert.equal(b.tick,t);assert.equal(g.collectAirdrop(),false);g.resume('USER');
    assert.ok(g.collectAirdrop());
    assert.equal(g.battleSpeed,b.normalPace);
    assert.equal(g.collectAirdrop(),false);
    const next=load();
    assert.equal(next.battle.tick,0);
    while(next.battle.tick<t)next.battle.step();
    assert.equal(next.battle.airdrop.supply,d.supply);
    assert.ok(next.canCollectAirdrop);
    assert.equal(next.teachingAirdrop,false);
});

function equipped() {
    const state=night();
    state.night.battleItem={id:PAGER.id,stock:3};
    validateState(state);
    return new BattleSimulation(state);
}

test('先用战斗道具，强化结束才发免费箱，额外库存不续用，免费随机序列不变',()=>{
    const b=equipped(), d=b.airdrop, free=new BattleSimulation(night()).airdrop;
    const due=Math.round(8*d.hz);
    free.advance(due);
    assert.ok(b.useBattleItem());
    assert.equal(d.supply,C.frenzy);
    assert.equal(b.useBattleItem(),false);
    assert.ok(d.collect(Math.round(2*d.hz)));
    assert.equal(d.until-d.activeFrom,Math.round(10*d.hz));
    for(let i=due;i<d.until;i++) d.advance(i);
    assert.equal(d.start,0);
    assert.equal(d.at(d.until-1).airdrop,C.frenzy);
    d.advance(d.until);
    assert.equal(d.start,d.until);
    assert.equal(d.supply,free.supply);
    assert.equal(d.fromRight,free.fromRight);
    b.tick=d.start+Math.round(20*d.hz);
    assert.equal(b.useBattleItem(),false);
    assert.equal(b.battleItemUsed,true);
});

test('免费箱飞行、开箱和加成期间禁止呼叫，免费金伞也不消耗道具，漏接付费箱仍算使用',()=>{
    const b=equipped(), d=b.airdrop;
    d.rng.range=n=>n===100?99:0;
    d.advance(b.tick=Math.round(8*d.hz));
    assert.equal(d.supply,C.frenzy);
    assert.equal(b.useBattleItem(),false);
    assert.ok(d.collect(b.tick+=Math.round(2*d.hz)));
    assert.equal(b.useBattleItem(),false);
    b.tick=d.until-1;
    assert.equal(b.useBattleItem(),false);
    assert.equal(b.battleItemUsed,false);
    b.tick++;
    assert.ok(b.useBattleItem());
    const start=d.start;
    d.advance(b.tick+=Math.round(100*d.hz));
    assert.equal(d.start,start);
    assert.equal(b.useBattleItem(),false);
    assert.equal(d.active(b.tick),false);
});

test('免费箱落地后可用道具，旧场次漏接免费箱不补发',()=>{
    for (const rule of ['VILLAGE_AIRDROP_1','VILLAGE_AIRDROP_2',C.rule]) {
        const state=night();
        state.night.airdropRule=rule;
        validateState(state);
        const d=new BattleSimulation(state).airdrop;
        d.advance(Math.round(8*d.hz));
        d.advance(Math.round(70*d.hz));
        assert.equal(d.start,Math.round(8*d.hz));
    }
    const b=equipped(),d=b.airdrop;
    d.advance(b.tick=Math.round(8*d.hz));
    b.tick+=Math.ceil((C.carry+C.fall)*d.hz);
    assert.ok(b.useBattleItem());
    assert.equal(d.supply,C.frenzy);
});

test('空投新局半秒生效，旧局读档仍按原时点生效，投放顺序和强化时长不变',()=>{
    const current=night(), previous=structuredClone(current);
    assert.equal(current.night.airdropRule,C.rule);
    previous.night.airdropRule='VILLAGE_AIRDROP_1';
    const restored=[current,previous].map(state=>{
        const disk=new Map(), port={read:k=>disk.get(k)??null,write:(k,v)=>disk.set(k,v)};
        const save=new SaveStore(port);
        save.inspect(); save.prepare(state,'NORMAL',true); save.commit();
        const session=new GameSession(new SaveStore(port),()=>state.legacy.lastRationDate);
        session.load();
        return session.battle.airdrop;
    });
    const [fast,old]=restored;
    assert.equal(fast.timing.open,.10);
    assert.equal(fast.timing.flight,.40);
    let collected=0;
    for(let i=0;i<=Math.round(fast.hz*60);i++){
        fast.advance(i);old.advance(i);
        assert.equal(fast.start,old.start);
        if(!fast.canCollect(i)) continue;
        assert.equal(fast.supply,old.supply);
        collected++;
        for(const d of restored){
            assert(d.collect(i));
            const tick=i+Math.round((d === fast ? .50 : 1.07)*d.hz);
            assert.equal(d.activeFrom,tick);
            assert.equal(d.at(tick-1).airdrop,undefined);
            assert.equal(d.at(tick).airdrop,d.supply);
            assert.equal(d.until-tick,Math.round(d.supply.seconds*d.hz));
        }
    }
    assert.equal(collected,1);
});

function pagerVillage() {
    const disk=new Map(), fault={};
    const port={read:key=>disk.get(key)??null,remove:key=>disk.delete(key),write(key,value) {
        disk.set(key,value);
        if(fault.after===key) throw Error('write interrupted');
    }};
    const open=()=>{ const g=new GameSession(new SaveStore(port),()=>'2026-12-15'); g.load(); return g; };
    const g=open();
    g.newVillage();
    prepareTestOpening(g.state);
    g.state.legacy.lastRationDate='2026-12-15';
    g.state.coins=200;
    g.buyItem(PAGER.id);
    assert.match(g.error,/第 6 波/);
    assert.equal(g.state.coins,200);
    setTestWave(g.state,7);
    grantTestHero(g.state,'Hero:zhizhuo');
    g.state.selectedHeroes=['Hero:zhizhuo'];
    return {g,open,fault};
}
const carry={type:'NIGHT',battleItem:PAGER.id};
const stock=g=>g.villageItems.backpack().items[PAGER.id]??0;

test('战斗道具备战需有库存和出战英雄，旧战斗不能伪造携带',()=>{
    const {g}=pagerVillage();
    g.command(carry);
    assert.match(g.error,/背包里没有/);
    assert.equal(g.state.phase,'DAY');
    g.buyItem(PAGER.id);
    assert.equal(g.state.coins,185,g.error);
    assert.equal(stock(g),1);
    g.state.selectedHeroes=[];
    g.command(carry);
    assert.equal(g.state.phase,'DAY');
    assert.match(g.error,/带英雄/);
    const state=night();
    state.night.battleItem={id:PAGER.id,stock:0};
    assert.throws(()=>validateState(state),/战斗道具/);
    state.night.battleItem.stock=1;
    state.night.airdropRule='VILLAGE_AIRDROP_2';
    assert.throws(()=>validateState(state),/战斗道具/);
});

test('暂停和过期回调不耗道具，重开、读档和回村撤销本场使用',()=>{
    const {g,open}=pagerVillage();
    g.buyItem(PAGER.id);
    g.command(carry);
    assert.ok(g.battle,g.error);
    const before=g.battle;
    g.pause('USER');
    assert.equal(g.useBattleItem(before),false);
    g.resume('USER');
    assert.ok(g.useBattleItem(before));
    g.pause('CHOICE');g.abandonNight('RESTART');g.resume('CHOICE');
    assert.notEqual(g.battle,before);
    assert.equal(g.useBattleItem(before),false);
    assert.ok(g.useBattleItem(g.battle));
    const loaded=open();
    assert.equal(stock(loaded),1);
    assert.equal(loaded.battle.battleItemUsed,false);
    assert.ok(loaded.useBattleItem(loaded.battle));
    loaded.pause('CHOICE');loaded.abandonNight();loaded.resume('CHOICE');
    assert.equal(open().state.phase,'DAY');
    assert.equal(stock(open()),1);
});

test('胜败时仅结算已释放的那一件，漏接、余量及背包写入后重试均不重复扣',()=>{
    const {VILLAGE_ITEM_KEYS}=read('storage/VillageItemStorage');
    for(const outcome of ['WIN','LOSE']) for(const mode of ['unused','used','retry']) {
        const {g,open,fault}=pagerVillage();
        g.buyItem(PAGER.id);g.buyItem(PAGER.id);
        g.command(carry);
        const b=g.battle;
        assert.ok(b,g.error);
        assert.deepEqual(g.state.night.battleItem,{id:PAGER.id,stock:2});
        if(mode!=='unused') {
            assert.ok(g.useBattleItem(b));
            b.tick=Math.round(b.airdrop.hz*7);
            assert.equal(g.useBattleItem(b),false);
        }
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
