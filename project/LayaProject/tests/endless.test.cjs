const {test}=require("node:test"), assert=require("node:assert/strict"), path=require("node:path");
const read=id=>require(path.join(process.env.DAIDAI_TEST_BUILD,id));
const {GameSession}=read("game/GameSession"), {SaveStore}=read("storage/SaveStore");
const {createGame}=read("game/VillageRules"), {setTestWave,prepareTestOpening,grantTestHero}=read("game/TestTools");
const {beginEndless,endlessField,supplyPool,supplyChoices,selectSupply,validEndless}=read("game/Endless");
const {ENEMIES}=read("config/EnemyConfig");
const hero="Hero:zhizhuo", ally="Hero:songlei";
function fixture(day=13) {
    const values=new Map(),port={read:k=>values.get(k)??null,write:(k,v)=>{
        if(port.fail&&k.includes(".save."))throw Error("interrupted");
        values.set(k,v);
    },remove:k=>values.delete(k)};
    const load=()=>{const game=new GameSession(new SaveStore(port));game.load();return game;};
    const game=load(),s=createGame(42);
    setTestWave(s,day);prepareTestOpening(s,hero);grantTestHero(s,ally);s.selectedHeroes=[hero];
    s.legacy.lastRationDate=game.taskDate;
    game.submit(s,false,"CLEAN_START");game.pauses.clear();
    assert.equal(game.error,"");return {game,load,port};
}
function oldRun(s,seed) {
    const r=beginEndless(s,seed);delete r.flow;r.version=2;return r;
}
function oldChallenge(g){
    const s=structuredClone(g.state);s.endless=oldRun(s,41);g.submit(s);
}
function play(game){
    for(let i=0;i<3000&&game.endless?.step==="fight"&&!game.error;i++)game.update(.1);
    assert.equal(game.error,"");assert.notEqual(game.endless?.step,"fight");
}
test("无尽：12胜解锁，拒绝空队和未招募英雄",()=>{
    const {game}=fixture(12);game.prepareEndless();assert.equal(game.endlessDraft,null);
    assert.throws(()=>beginEndless(game.state,1));
    const {game:g}=fixture();g.prepareEndless();
    g.command({type:"SET_HERO_TEAM",ids:["Hero:longlong"]});assert(g.error);
    g.command({type:"SET_HERO_TEAM",ids:[]});g.startEndless();assert(!g.endless);
    assert.deepEqual(g.state.selectedHeroes,[hero]);
});
test("无尽：独立备战，本局锁人，退出不改村庄、阵容或英雄寿命",()=>{
    const {game:g,load}=fixture();const before=structuredClone(g.state);
    g.prepareEndless();g.command({type:"SET_HERO_TEAM",ids:[ally]});g.startEndless();
    assert.deepEqual(g.endless.team,[ally]);assert(!g.battle.airdrop);
    g.command({type:"SET_HERO_TEAM",ids:[hero]});assert.deepEqual(g.endless.team,[ally]);
    g.pause("CHOICE");g.abandonNight("RESTART");assert.equal(g.endless.step,"fight");
    g.abandonNight();assert.equal(g.endless.step,"result");
    g.leaveEndless(false);assert.deepEqual(g.state,before);assert.deepEqual(load().state,before);
});
test("无尽旧局：断点重建同一波，空投保存失败重试、掉落与已守纪录不重复",()=>{
    const {game:g,load,port}=fixture();
    const origin=structuredClone(g.state);
    oldChallenge(g);g.update(.1);
    const battle=load();assert.deepEqual(battle.state.wave,g.state.wave);
    play(battle);assert.equal(battle.endless.step,"drop");
    const snapshot=structuredClone(battle.endless), options=battle.endlessOptions;
    assert.equal(options.length,1);
    const restored=load();assert.deepEqual(restored.endless,snapshot);assert.deepEqual(restored.endlessOptions,options);
    assert.equal(restored.state.legacy.endlessBest.waves,1);
    port.fail=true;restored.openEndlessDrop();assert(restored.saves.pending);
    port.fail=false;restored.retry();assert(!restored.saves.pending);assert.equal(restored.error,"");
    const committed=load();assert.equal(committed.endless.step,"fight");
    const after=structuredClone(committed.endless);committed.openEndlessDrop();assert.deepEqual(committed.endless,after);
    committed.pause("CHOICE");committed.abandonNight();const result=load();
    assert.equal(result.endless.step,"result");result.leaveEndless(false);
    const final=load().state;
    assert.deepEqual(final.battleLoot??{},after.loot);assert.equal(final.legacy.endlessBest.waves,1);
    assert.deepEqual(final.rng,origin.rng);assert.deepEqual(final.wave,origin.wave);
    assert.deepEqual(final.heroCards,origin.heroCards);assert.deepEqual(final.dailyTasks,origin.dailyTasks);
    assert.equal(final.gate,origin.gate);assert.equal(final.coins,origin.coins);
});
test("无尽：三波首领、金色强化和已解锁的候选范围",()=>{
    const s=fixture().game.state,r=oldRun(s,33);
    for(let i=0;i<30;i++){
        r.won=i;
        const bosses=endlessField(s,r).wave.entries.filter(e=>ENEMIES[e.kind].boss);
        assert.equal(bosses.length,(i+1)%3?0:(i+1)%24?1:2);
        assert(bosses.every(e=>e.kind==="enemy_chief"));
    }
    s.towers=[];s.patrol.skillCards.skills={};r.step="drop";r.won=12;
    const dir=supplyPool(s,r),keys=dir.map(a=>a.id);
    assert(keys.includes(hero)&&!keys.includes(ally));
    assert(!keys.some(id=>["spin","power","repair","haste"].includes(id)||id.startsWith("ammo:")));
    assert(!keys.some(id=>id.startsWith("cd:")&&!r.slots.includes(id.slice(3))));
    const offers=supplyChoices(s,r);assert.equal(new Set(offers.map(a=>a.id)).size,3);
    assert(offers[0].golden);
    for(const offer of offers)assert.equal(offer.amount,offer.golden?1:2*dir.find(a=>a.id===offer.id).amount);
    assert.throws(()=>selectSupply(s,r,ally));selectSupply(s,r,offers[0].id);assert.throws(()=>selectSupply(s,r,offers[0].id));
});
test("无尽旧局：逐波保存，战败后的杂物和最高成绩保留，刷新不重复发放",()=>{
    const {game:g,load}=fixture();oldChallenge(g);
    for(let i=0;i<100;i++){
        play(g);if(g.endless.step==="result")break;
        const {won}=g.endless;
        if(won%3===0){g.openEndlessDrop();assert(g.endlessPicker);assert.equal(g.endlessOptions.length,3);}
        for(let j=0;j<50;j++)g.update(.1);
        assert.equal(g.battle.tick,0);
        g.chooseEndless(g.endlessOptions[0].id);assert.equal(g.error,"");
    }
    const report=load().endless;assert.equal(report.step,"result");assert(report.won>=3);
    g.leaveEndless(true);assert(g.endlessAgain);const s=load().state;
    assert.deepEqual(s.battleLoot??{},report.loot);assert.equal(s.legacy.endlessBest.waves,report.won);
    assert.equal(s.completed,12);assert.equal(s.day,13);assert(!s.endless);
});
test("无尽：拒绝越权断点和捏造的入库数量",()=>{
    const s=fixture().game.state,r=beginEndless(s,31);
    assert(validEndless(s,r));
    for(const change of [{boosts:{fake:10}},{team:[ally,ally]},{slots:["fake"]},{gate:201},{ammo:{}},{loot:{fake:2}},{step:"drop"},{won:100}])
        assert(!validEndless(s,{...r,...change}),JSON.stringify(change));
});
test("无尽榜与闯关榜同一好友不同分，阵容只跟随刷新纪录的那次写入",()=>{
    const {SCORE_KEY,ENDLESS_KEY,createScoreStore,rankFriends}=require("../build-templates/wxgame/openDataContext/score-store.js");
    const records=new Map([[SCORE_KEY,"100"]]);
    const data=()=>({KVDataList:[...records].map(([key,value])=>({key,value}))});
    const scores=createScoreStore({getUserCloudStorage(o){o.success(data());},setUserCloudStorage(o){for(const v of o.KVDataList) records.set(v.key,v.value);o.success();}},ENDLESS_KEY);
    assert.equal(ENDLESS_KEY,"daidai_best_endless_kills_v1");records.set("daidai_best_endless_v1",JSON.stringify({waves:999,team:"旧榜"}));
    scores.request(18,undefined,"智卓");scores.request(17,undefined,"宋磊");
    assert.equal(rankFriends([data()]).rows[0].score,100);
    const row=rankFriends([data()],ENDLESS_KEY).rows[0];assert.equal(row.score,18);assert.equal(row.team,"智卓");
});
test("无尽：备战跨天，村礼写入村庄，重试后临时阵容和领取日均保留",()=>{
    const {game:g,port,load}=fixture();
    g.enter();g.pause("CHOICE");g.prepareEndless();g.command({type:"SET_HERO_TEAM",ids:[ally]});
    g.hide();g.today=()=>"2099-01-01";g.show();assert(g.pauses.has("DAILY_RATION"));
    port.fail=true;g.claimDailyRation();assert(g.saves.pending);port.fail=false;g.retry();
    assert.equal(g.error,"");assert(!g.pauses.has("DAILY_RATION"));assert(!g.pauses.has("WAIT_RESUME"));
    assert.equal(load().state.legacy.lastRationDate,g.taskDate);
    assert.deepEqual(g.state.selectedHeroes,[hero]);assert.deepEqual(g.endlessDraft.selectedHeroes,[ally]);
    g.startEndless();assert.deepEqual(g.endless.team,[ally]);assert(!g.pauses.size);
});
test("无尽：旧箱原样恢复，新局自然昼夜、特殊波和已开放的双首领",()=>{
    const {endlessStage}=read("game/Endless");
    const s=fixture(61).game.state,r=oldRun(s,31);
    s.handaNightReady=true;
    const light=new Set();
    for(let i=0;i<12;i++){
        r.won=i;
        const field=endlessField(s,r);
        assert(!field.handaNightReady);light.add(read("game/EnemySeed").naturalBattleLighting(field));
    }
    assert.equal(light.size,2);assert(s.handaNightReady);
    assert.deepEqual([6,7,9,11,23].map(won=>endlessStage({...r,won})),["怪物大军","疾行突袭","重装来袭","金色首领","双首领"]);
    r.won=23;
    const chiefs=r=>new Set(endlessField(s,r).wave.entries.filter(e=>ENEMIES[e.kind].boss).map(e=>e.kind));
    assert.equal(chiefs(r).size,2);
    r.version=1;delete r.levels;
    assert.equal(chiefs(r).size,1);assert(endlessField(s,r).handaNightReady);
    r.step="drop";r.won=12;s.legacy.endlessBest={waves:12,team:[hero]};
    assert(validEndless(s,r));assert(!supplyChoices(s,r).some(a=>a.golden||a.id.startsWith("talent:")));
    for(const a of supplyPool(s,r))r.boosts[a.id]=a.cap;
    assert.deepEqual(supplyChoices(s,r).map(a=>a.id),["repair"]);
    r.gate+=r.boosts.capacity;
    assert.equal(supplyChoices(s,r).length,0);assert(!validEndless(s,r));
});
function actorBattle(id,boosts={},won=14){
    const {game:g}=fixture(61),s=g.state;
    grantTestHero(s,id);s.selectedHeroes=id==="Hero:sibeier"?[id,hero]:[id];
    const r=s.endless=oldRun(s,41);r.won=won;r.boosts=boosts;
    g.enterEndless(s);return g;
}
test("无尽：全部英雄的专属强化仅给出战成员，四辈儿单人不产生分身或祈祷",()=>{
    const roster=read("config/HeroCardConfig").HERO_CARD_ROSTER;
    assert.equal(roster.length,17);
    for(const {actorId:id} of roster){
        const g=actorBattle(id,{},0),s=g.endlessVillage,r=s.endless;
        const pool=supplyPool(s,r);
        const a=pool.find(a=>a.id===(id==="Hero:sibeier"?"prayer":"talent:"+id));
        assert(a,id);assert(pool.every(a=>!a.id.startsWith("talent:")||r.team.includes(a.id.slice(7))));
        const b=actorBattle(id,{[a.id]:a.amount},0).battle;
        for(let i=0;i<3000&&!b.outcome;i++)b.step();
        assert.equal(b.outcome,"WIN",id);
        if(id==="Hero:sibeier"){
            r.team=[id];assert(!supplyPool(s,r).some(a=>[id,"prayer","copy"].includes(a.id)));
        }
    }
});
test("无尽：龙龙射程和出手间隔、马国成普攻双拳加速",()=>{
    function hits(id,boosts){
        const b=actorBattle(id,boosts).battle;
        let count=0,first,interval;
        for(let i=0;i<850&&!b.outcome;i++){
            b.step();
            if(b.longlong?.attack?.start===i&&first===undefined){first=i;interval=b.longlong.fieldReadyAt-i;}
            for(const ev of b.feedback)if(ev.type.endsWith("Hit")&&ev.hurt?.length)count++;
        }
        return {count,first,interval};
    }
    const dragon="Hero:longlong",ma="Hero:maguocheng",base=hits(dragon,{});
    assert(hits(dragon,{["speed:"+dragon]:120}).interval<base.interval);
    assert(hits(dragon,{["reach:"+dragon]:60}).first<base.first);
    assert(hits(ma,{["speed:"+ma]:120}).count>hits(ma,{}).count);
});
test("无尽：护门只救一次，金色不能重复选取，等级随存档保留",()=>{
    const g=actorBattle(hero,{rescue:1},12),b=g.battle;
    b.gate=0;b.step();assert(b.endlessRescued);assert.equal(b.effectiveGate,50);
    b.gate=0;b.step();assert.equal(b.outcome,"LOSE");
    const s=g.endlessVillage,r=s.endless;r.levels.rescue=1;r.rescued=true;
    s.legacy.endlessBest={waves:r.won,team:r.team};assert(validEndless(s,r));
    assert(!validEndless(s,{...r,levels:{}}));assert(!supplyChoices(s,r).some(a=>a.id==="rescue"));
    g.enterEndless(s);g.battle.gate=0;g.battle.step();assert.equal(g.battle.outcome,"LOSE");
});
test("无尽：额外战技、连投和炮塔额外目标实际生效",()=>{
    const {game:g}=fixture(61),s=g.state;
    const {DRAGON_POISON_TACTIC:poison}=read("config/TacticConfig");
    s.tactics.learned.push(poison);s.tactics.equipped=poison;
    const r=s.endless=oldRun(s,41);r.won=12;
    r.boosts={["cast:"+poison]:1,repeat:1,volley:1};
    const eligible=supplyPool(s,r).filter(a=>a.golden).map(a=>a.id);
    assert(Object.keys(r.boosts).every(id=>eligible.includes(id)));
    g.enterEndless(s);
    const b=g.battle,spin=b.patrol.spin;
    assert.equal(b.usesLeftFor(b.tactics[0]),2);
    let t=0;
    for(;!spin.ready&&t<1200;t++)spin.advance(t,[]);
    for(let i=0;i<2;i++){
        assert(spin.throwAt(t,spin.center));
        while(spin.flying&&t<2000)spin.advance(t++,[]);
        spin.advance(t++,[]);
        assert.equal(spin.ready,i===0);
    }
    function shots(volley){
        r.boosts=volley?{volley:1}:{};
        g.enterEndless(s);
        const battle=g.battle,targets=new Map();
        const hit=battle.towerHit.bind(battle);
        battle.towerHit=(e,...args)=>{
            if(args.at(-1)==="ARROW")targets.set(battle.tick,(targets.get(battle.tick)||0)+1);
            return hit(e,...args);
        };
        for(let i=0;i<2000&&!battle.outcome;i++)battle.step();
        return Math.max(...targets.values());
    }
    assert.equal(shots(false),1);assert.equal(shots(true),2);
});

test("无尽：二姐专属强化和普攻速度进入战斗，普通上限为累计增加 25 个百分点",()=>{
    const id="Hero:erjie", key="talent:"+id;
    const g=actorBattle(id,{[key]:25,["speed:"+id]:60});
    const a=supplyPool(g.endlessVillage,g.endless).find(item=>item.id===key);
    assert.deepEqual([a.stat,a.amount,a.cap],["升拳概率",5,25]);
    assert.equal(g.battle.erjie.uppercutBonus,25);
    assert.equal(g.battle.erjie.endlessSpeed,1.6);
    assert(!supplyChoices(g.endlessVillage,g.endless).some(item=>item.id===key));
});

function stream(ids=[hero],seed=42){
    const v=fixture(61),g=v.game,s=structuredClone(g.state);
    for(const id of ids)grantTestHero(s,id);
    s.selectedHeroes=ids;s.endless=beginEndless(s,seed);g.submit(s);assert.equal(g.error,"");
    return v;
}
function until(g,ready,limit=3000) {
    for(let i=0;i<limit&&!ready()&&g.endless.step==="fight"&&!g.error;i++)g.update(.1);
    assert.equal(g.error,"");assert.ok(ready(),JSON.stringify([g.endless.kills,g.endless.step,[...g.pauses]]));
}
test("连续无尽：首箱飞行不停，点击才暂停三选一，保存失败重试不回场、不重复领取",()=>{
    const {game:g,port,load}=stream(),b=g.battle;
    until(g,()=>g.flightBox);
    const at=b.tick;assert(g.endless.kills>=6&&g.endless.kills<=12);assert(!g.endlessGold);
    until(g,()=>g.endlessElapsed>=3);assert(b.tick>at);
    g.openEndlessDrop();assert(g.endlessPicker);assert.equal(g.endlessOptions.length,3);
    const paused=b.tick,heroes=b.hero,items=structuredClone(g.endlessOptions);
    for(let i=0;i<50;i++)g.update(.1);
    assert.equal(b.tick,paused);assert.deepEqual(g.endlessOptions,items);
    const item=items.find(a=>a.id!=="repair"&&!a.id.startsWith("ammo:"));
    port.fail=true;g.chooseEndless(item.id);assert(g.saves.pending);
    g.update(.1);assert.equal(b.tick,paused);
    port.fail=false;g.retry();assert(!g.saves.pending);assert.equal(g.battle,b);assert.equal(b.hero,heroes);
    assert.equal(g.endless.boosts[item.id],item.amount);
    g.chooseEndless(item.id);assert.equal(g.endless.boosts[item.id],item.amount);
    g.update(.1);assert(b.tick>paused);
    const restored=load();assert.equal(restored.endless.boosts[item.id],item.amount);assert(!restored.flightBox);
    restored.pause("CHOICE");restored.abandonNight();assert.equal(restored.endless.step,"result");
    const report=load().endless;assert.equal(report.kills,restored.endless.kills);assert(report.kills<20);
});
test("连续无尽：不清场不换英雄，20杀自动存档，未领箱跨档保留，独立击杀纪录和杂物只计一次",()=>{
    const {game:g,load}=stream([hero,ally,"Hero:longlong"]),b=g.battle;
    const members=[b.hero,b.songLei,b.longlong],world=g.state.rng.world;
    until(g,()=>g.endless.kills>=20);
    const first=g.flightBox,mark=b.tick,restored=load();
    assert(first);assert.equal(restored.endless.kills,g.endless.kills);
    assert.deepEqual(restored.flightBox,first);
    assert.equal(restored.state.legacy.endlessKillBest.kills,g.endless.kills);
    assert(!g.state.legacy.endlessBest);assert.equal(g.state.rng.world,world);
    until(g,()=>g.endless.kills>=62);
    assert.equal(g.battle,b);assert.equal(b.hero,members[0]);assert.equal(b.songLei,members[1]);assert.equal(b.longlong,members[2]);
    assert(b.tick>mark);assert.equal(b.outcome,null);assert.equal(g.endless.flow.chiefs,1);
    until(g,()=>g.flightBox?.kind==="chief"&&g.endlessElapsed>2);
    assert(g.endless.flow.boxes.includes(first));
    g.openEndlessDrop();assert.equal(g.endlessOptions.length,3);g.chooseEndless(g.endlessOptions[0].id);
    assert.equal(g.flightBox,first);assert.equal(g.battle,b);
    g.pause("CHOICE");g.abandonNight();const saved=load();
    const report=saved.endless;assert.equal(report.step,"result");
    assert.equal(report.kills,b.loot.killCount);assert.equal(report.kills,saved.state.legacy.endlessKillBest.kills);
    assert.equal(Object.values(report.loot).reduce((n,k)=>n+k,0),b.loot.drops.length);
    saved.leaveEndless(false);const after=load().state;
    assert.deepEqual(after.battleLoot??{},report.loot);assert.equal(after.completed,60);assert(!after.endless);
});
test("连续无尽：英雄全程在场，重复升级不打断战斗，击杀首领获得金箱",()=>{
    const {game:g}=stream([hero,"Hero:erjie","Hero:longlong"],84),b=g.battle;
    b.testGateInvulnerable=true;
    for(let i=0;i<5000&&!g.error;i++){
        g.update(.1);
        if(g.flightBox&&g.endlessElapsed>2&&!g.endlessLast){
            g.openEndlessDrop();assert(g.endlessPicker);assert.equal(g.endlessOptions.length,3);
            const gold=g.endlessGold;
            if(gold){assert(g.endless.kills>=240);assert(g.endlessOptions[0].golden);}
            g.chooseEndless(g.endlessOptions[0].id);
            assert.equal(g.battle,b);assert.equal(g.error,"");
            if(gold)return;
        }
    }
    assert.fail(g.error||"未收到金箱");
});
test("连续无尽：自然失守保存最后一只击杀和杂物，不会通关",()=>{
    const {game:g,load}=stream();until(g,()=>g.endless.step==="result",8000);
    const last=load().endless;
    assert(last.kills>0);assert.equal(last.kills,g.endless.kills);assert.equal(last.gate,0);
    assert.equal(last.step,"result");assert.equal(g.state.legacy.endlessKillBest.kills,last.kills);
});
test("连续无尽：所有在世英雄留场，跨20杀位置不会跳回出生点，已解锁首领机制有效",()=>{
    const {HERO_CARD_ROSTER}=read("config/HeroCardConfig");
    for (const {actorId:id} of HERO_CARD_ROSTER) {
        const team=id===hero?[hero,ally]:[id,hero],g=stream(team,54).game,b=g.battle;
        assert(b.nanlouToss&&b.princessCharm&&b.stumpMud&&b.floatfaceShift&&b.tractorRumble);
        until(g,()=>g.endless.kills>=19);
        const actors=b.scheduler.members.filter(m=>team.includes(m.id));
        assert.equal(actors.length,2);assert(actors.every(m=>m.phase==="active"),id);
        while(g.endless.kills<20&&b.tick<3000){
            const before=actors.map(m=>({...m.actor.position}));
            g.update(.02);
            assert.equal(g.battle,b);assert.equal(g.error,"");
            assert(actors.every((m,i)=>m.phase==="active"&&Math.hypot(m.actor.position.x-before[i].x,m.actor.position.y-before[i].y)<100),id);
        }
        assert(g.endless.kills>=20,id);
    }
});
test("连续无尽：20杀断点保存失败后按同一候选恢复，未领箱与普通战斗时间独立",()=>{
    const {game:g,load,port}=stream(),b=g.battle;
    port.fail=true;
    for(let i=0;i<800&&!g.saves.pending;i++)g.update(.1);
    assert(g.saves.pending);const tick=b.tick;assert(g.endless.kills>=20);
    const drop=structuredClone(g.flightBox);
    g.update(.1);assert.equal(b.tick,tick);port.fail=false;g.retry();
    assert.equal(g.battle,b);assert.equal(g.error,"");assert.equal(g.saves.pending,null);
    const again=load();assert.deepEqual(again.flightBox,drop);assert.equal(again.endless.kills,g.endless.kills);
    assert.equal(again.endless.gate,g.endless.gate);assert.deepEqual(again.endless.loot,g.endless.loot);
    assert.deepEqual(again.endlessOptions,g.endlessOptions);
});

test("无尽断点按整轮开局时间保留二姐拳法，旧挑战没有击飞",()=>{
    const id="Hero:erjie";
    const {game:g,load}=stream([id]);
    assert.equal(g.battle.erjie.groupLift,true);
    assert.equal(load().battle.erjie.groupLift,true);
    const old=structuredClone(g.endlessVillage);
    delete old.endless.erjieCombat;
    assert(validEndless(old,old.endless));
    g.enterEndless(old);
    assert.equal(g.battle.erjie.groupLift,false);
    old.endless.erjieCombat="unknown";assert(!validEndless(old,old.endless));
});

test("无尽断点保留马国成双拳和曹大壮主弹的开场距离", () => {
    const { game, load } = stream(["Hero:maguocheng", "Hero:caodazhuang"]);
    const current = load().battle;
    assert.deepEqual(current.maguocheng.fieldReach, { windup: 40, hit: 52 });
    assert.deepEqual(current.caodazhuang.fieldReach, { windup: 175, hit: 175 });
    const old = structuredClone(game.endlessVillage);
    delete old.endless.maguochengCombat;
    delete old.endless.caodazhuangCombat;
    assert(validEndless(old, old.endless));
    game.enterEndless(old);
    assert.deepEqual(game.battle.maguocheng.fieldReach, { windup: 46, hit: 64 });
    assert.deepEqual(game.battle.caodazhuang.fieldReach, { windup: 205, hit: 205 });
    old.endless.caodazhuangCombat = "unknown";
    assert(!validEndless(old, old.endless));
});
