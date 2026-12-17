const {test}=require('node:test'), assert=require('node:assert/strict');
const load=name=>require(process.env.DAIDAI_TEST_BUILD+"/"+name);
const {createGame,applyCommand}=load('game/VillageRules');
const {prepareTestOpening,setTestWave}=load('game/TestTools');
const {BattleSimulation}=load('game/BattleSimulation');
const {GOUBULI:C}=load('config/EnemyConfig');
const {validateState}=load('storage/StateValidation');
function night(day=34){
 const s=createGame(42);prepareTestOpening(s);setTestWave(s,day);
 s.selectedHeroes=[];s.legacy.lastRationDate='2026-12-16';applyCommand(s,{type:'NIGHT'}); validateState(s);return s
}
function solo(progress=0,day=34){
 const b=new BattleSimulation(night(day));b.cursor=b.base.wave.entries.length;
 b.base.towers.forEach(t=>t.kind=null);
 b.spawn(C.kind,progress*b.road.length,123,0);const e=b.enemies[0];
 return {b,e}
}
const {RULE}=load('config/RuleConfig');
const {tacticDefinition,SHIELD_TACTIC}=load('config/TacticConfig');
const {steamerPose}=load('view/GoubuliVisuals');
function until(b, ready){
    for (let n=0;n<1800 && !b.outcome && !ready();n++) b.step();
    assert.ok(ready(), '未在预期时间到达动作点 '+b.tick);
}
test('狗不理包子只替换自然普通波史莱姆，分档限量，存档和复盘保留原序',()=>{
    for(const day of [1,11,12,13,23,24,25,34,47,48,49,71,72,73,83,84,300]){
        const s=night(day),wave=s.wave,entries=wave.entries.filter(x=>x.kind===C.kind);
        const [min,max]=day<13||day%12===0?[0,0]:day<25?[1,1]:day<49?[1,2]:day<73?[2,2]:[2,3];
        assert.ok(entries.length>=min && entries.length<=max);
        assert.deepEqual(wave,night(day).wave);
        if(!max)continue;
        const old=structuredClone(s);
        for(const x of old.wave.entries)if(x.kind===C.kind)x.kind=C.base;
        validateState(old);
        const invalid=structuredClone(old);
        for(const x of invalid.wave.entries)if(x.kind===C.base)x.kind=C.kind;
        assert.throws(()=>validateState(invalid),/包子怪/);
    }
});
test('同波史莱姆为基准，不戴竹蜻蜓，六步按路程循环',()=>{
    const {b,e}=solo();
    b.spawn(C.base,0,54,0);
    const slime=b.enemies.at(-1);
    assert.equal(e.maxHp,Math.round(slime.maxHp*.8));
    assert.equal(e.speed,slime.speed*.85);
    const steps=[];
    for(let i=0;i<7;i++){
        e.walkDistance=e.speed*b.normalPace*(i+.1)/10;
        steps.push(steamerPose(e,b.normalPace).step);
    }
    assert.deepEqual(steps,[0,1,2,3,4,5,0]);
    const wave=new BattleSimulation(night());wave.testGateInvulnerable=true;
    until(wave,()=>wave.enemies.some(x=>x.kind===C.kind));
    assert.equal(wave.enemies.find(x=>x.kind===C.kind).copter,undefined);
});
test('减速不提前出手，停步、喷出、开盖回弹、复走，最后撞门共扣四点',()=>{
    const {b,e}=solo(),gate=b.gate;
    e.slowTicks=120;e.slow=.5;
    for(const [index,point] of [.35,.70].entries()){
        until(b,()=>e.steamer.elapsed===1);
        const at=e.progress;
        assert.ok(at>=point*b.road.length && at<=point*b.road.length+e.speed*RULE.step);
        until(b,()=>b.buns.length===1);
        assert.equal(e.progress,at);
        assert.equal(b.gate,gate-index);
        const [bun]=b.buns;
        assert.equal(bun.index,index);
        assert.equal(steamerPose(e,b.normalPace).time,0);
        assert.equal(bun.land-bun.start,Math.round(.8*b.normalPace/RULE.step));
        until(b,()=>!b.buns.length);
        assert.ok(e.progress>at);
        assert.equal(b.gate,gate-(index===0?1:3));
        assert.equal(b.feedback.filter(f=>f.type==='bunGate'&&!f.blocked).length,1);
    }
    until(b,()=>b.outcome);
    assert.equal(e.steamer.fired,2);
    assert.equal(b.gate,gate-4);
});
test('蓄力中眩晕定格，抓举打断，松手后从头蓄力，出手后倒带不返还弹药',()=>{
    const {b,e}=solo(.36);
    until(b,()=>e.steamer.elapsed===12);
    e.paralyzedUntil=b.tick+15;
    for(let i=0;i<15;i++)b.step();
    assert.equal(e.steamer.elapsed,12);
    e.maguochengHeld=true;b.step();delete e.maguochengHeld;
    assert.deepEqual(e.steamer,{fired:0});
    b.step();assert.equal(e.steamer.elapsed,1);
    until(b,()=>b.buns.length);
    e.rewind={start:b.tick,end:b.tick+12,origin:e.progress,to:0};
    until(b,()=>e.progress===0);
    assert.equal(e.steamer.fired,1);
    until(b,()=>b.buns[0]?.index===1);
    assert.ok(e.progress/b.road.length>=.7);
    until(b,()=>b.outcome);
    assert.equal(b.gate,196);
});
test('离手前击倒取消投掷，离手后击倒要等落地，最后一点耐久可失守或由城门打烊挡住',()=>{
    for(const mode of ['before','win','lose','shield']){
        const {b,e}=solo(.36);
        b.gate=mode==='win'?2:1;
        if(mode==='before')until(b,()=>e.steamer.elapsed===12);
        else until(b,()=>b.buns.length===1);
        e.hp=0;b.step();
        if(mode!=='before'){
            assert.equal(b.outcome,null);
            until(b,()=>b.buns[0]?.land===b.tick);
            assert.equal(b.outcome,null);
            if(mode==='shield'){b.tactic=tacticDefinition(SHIELD_TACTIC);b.bellTicks=5}
            b.step();
            const event=b.feedback.find(f=>f.type==='bunGate');
            assert.equal(event.blocked,mode==='shield');
        }
        assert.equal(b.gate,mode==='lose'?0:1);
        assert.equal(b.outcome,mode==='lose'?'LOSE':'WIN');
    }
});
