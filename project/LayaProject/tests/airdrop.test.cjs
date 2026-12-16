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

test('独立随机序列，同波重来按原时点与顺序，开箱不改变下次投放',()=>{
    const s=night(), seed=structuredClone(s.rng);
    const a=new BattleSimulation(s).airdrop,b=new BattleSimulation(s).airdrop;
    let last=0, count=0;
    for(let i=0;i<a.hz*800;i++) {
        a.advance(i);b.advance(i);
        if(i!==a.start) continue;
        assert.equal(b.start,i);
        assert.equal(a.fromRight,b.fromRight);
        assert.equal(a.supply,b.supply);
        if(!count)assert.equal(i,Math.round(8*a.hz));
        else assert.ok((i-last)/a.hz>=15-1e-6&&(i-last)/a.hz<=22+1e-6);
        assert.equal(a.collect(i),false);
        assert.equal(a.collect(i+Math.round(2*a.hz)),true);
        last=i;count++;
    }
    assert.ok(count>32);
    assert.deepEqual(s.rng,seed);
});

test('释放前不可领，触地前最后一步仍可领，重复点击和落地后均无效',()=>{
    const drop=new Airdrop(night(), 1);
    drop.advance(160);
    assert.equal(drop.canCollect(187),false);
    assert.equal(drop.canCollect(188),true);
    assert.equal(drop.canCollect(264),false);
    assert.equal(drop.collect(264),false);
    drop.advance(600);
    assert.equal(drop.collect(703),true);
    assert.equal(drop.collect(703),false);
    assert.equal(drop.active(drop.activeFrom-1),false);
    assert.equal(drop.active(drop.activeFrom),true);
    assert.equal(drop.active(drop.until-1),true);
    assert.equal(drop.active(drop.until),false);
});

test('四种补给精确覆盖 30/30/25/15 桶，保留光环、图腾与原有增益',()=>{
    const a=new Airdrop(night(),1), counts=C.supplies.map(()=>0);
    for(let i=0;i<100;i++){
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

test('金伞落地前一刻领取，下一箱提前飞入不会顶掉十秒强化',()=>{
    const d=new Airdrop(night(),1);
    d.rng.range=n=>n===100?99:0;
    d.advance(160);
    assert.ok(d.collect(263));
    const end=d.until;
    assert.equal(end-d.activeFrom,200);
    d.rng.range=()=>0;
    d.advance(460);
    assert.equal(d.supply,C.supplies[0]);
    assert.equal(d.at(460).airdrop,C.supplies[3]);
    assert.equal(d.at(end-1).airdrop,C.supplies[3]);
    assert.equal(d.at(end).airdrop,undefined);
    assert.ok(d.collect(488));
    assert.equal(d.at(d.activeFrom).airdrop,C.supplies[0]);
});

test('空投新局半秒生效，旧局读档仍按原时点生效，投放顺序和强化时长不变',()=>{
    const current=night(), previous=structuredClone(current);
    assert.equal(current.night.airdropRule,'VILLAGE_AIRDROP_2');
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
    assert(collected>=2);
});
