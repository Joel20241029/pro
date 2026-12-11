const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const read = name => require(path.join(process.env.DAIDAI_TEST_BUILD, name));
const { createGame, applyCommand } = read('game/VillageRules');
const { ownsTowerAmmo } = read('game/GameState');
const { GameSession } = read('game/GameSession');
const { SaveStore } = read('storage/SaveStore');
const { BattleSimulation } = read('game/BattleSimulation');
const { towerStats } = read('game/TowerStats');
const { DailyTaskCombat } = read('game/DailyTaskCombat');
const { PEA_AMMO_OFFER, ICE_AMMO_OFFER, BAMBOO_AMMO_OFFER } = read('config/ShopConfig');
const { PEA_BURST } = read('config/DefenseConfig');
const { appearanceSeed } = read('game/EnemySeed');
const { SPLIT_TACTIC, tacticDefinition } = read('config/TacticConfig');
const { prepareTestOpening } = read('game/TestTools');
const { CombatPresentation } = read('view/CombatPresentation');
const { ProjectileMotion } = read('view/ProjectileMotion');

function village(proc) {
    const seed=Array.from({length:100},(_,i)=>i+1).find(seed=>{
        const state=createGame(seed);
        const roll=appearanceSeed(PEA_BURST.seedDomain,state.rng.world,state.run,state.day,0,0);
        return (roll % PEA_BURST.chanceScale < PEA_BURST.chance) === proc;
    });
    const s=createGame(seed);
    prepareTestOpening(s);
    s.selectedHeroes=[];
    s.people.forEach(p=>{p.traits=[];});
    s.ammoLevels.PEA=1;
    s.towers[0].kind='PEA';
    applyCommand(s,{type:'NIGHT'});
    return s;
}

function fixture(s,hitPoints=[100],split=false) {
    const ledger=new DailyTaskCombat(), b=new BattleSimulation(s,ledger);
    b.base.towers.slice(1).forEach(t=>{t.operator=null;});
    b.patrol=null;
    b.cursor=b.base.wave.entries.length;
    hitPoints.forEach((hp,i)=>{
        b.spawn('enemy_raider',95-i*10,17,0);
        Object.assign(b.enemies.at(-1),{hp,maxHp:hp,speed:0});
    });
    if(split){b.tactic=tacticDefinition(SPLIT_TACTIC);b.bellTicks=100;}
    return {b,ledger,enemies:[...b.enemies]};
}
function stepTo(b,tick) {
    const events=[];
    while(b.tick<=tick&&!b.outcome){b.step();events.push(...b.feedback.filter(event=>event.type==='shot'));}
    return events;
}

test('pea unlock costs 36, shares upgrade and saves atomically with the three approved prices',()=>{
    assert.deepEqual([PEA_AMMO_OFFER.coins,ICE_AMMO_OFFER.coins,BAMBOO_AMMO_OFFER.coins],[36,48,60]);
    const keys=new Map(),port={read:key=>keys.get(key)??null,write:(key,value)=>keys.set(key,value),remove:key=>keys.delete(key)};
    const game=new GameSession(new SaveStore(port));game.load();game.newVillage();
    const coins=game.state.coins;
    assert(!ownsTowerAmmo(game.state,'PEA'));
    game.buyItem(PEA_AMMO_OFFER.id);
    assert.equal(game.state.coins,coins-36);
    assert.equal(game.state.ammoLevels.PEA,1);
    game.buyItem(PEA_AMMO_OFFER.id);
    assert.equal(game.state.coins,coins-36);
    assert.deepEqual(game.villageItems.backpack().items,{});
    game.command({type:'TOWER',index:0,kind:'PEA'});
    game.command({type:'UPGRADE_AMMO',kind:'PEA',level:1});
    const reopened=new GameSession(new SaveStore(port));reopened.load();
    assert.equal(reopened.state.ammoLevels.PEA,2);
    assert.equal(reopened.state.towers[0].kind,'PEA');
});

test('single and triple rolls use fixed ticks, and the triple reload starts after its final pea',()=>{
    const single=fixture(village(false));
    assert.deepEqual(stepTo(single.b,10).map(e=>e.shot.tick),[0]);
    assert.equal(single.ledger.peaBursts,0);

    const {b,ledger,enemies}=fixture(village(true));
    const first=stepTo(b,0);
    const initialCharge=b.charge[0];
    const later=stepTo(b,10);
    assert.deepEqual([...first,...later].map(e=>e.shot.tick),[0,5,10]);
    assert.equal(b.charge[0],initialCharge);
    assert.equal(ledger.peaBursts,1);
    const damage=Math.floor(towerStats(b.base,'PEA',1).damage);
    assert.equal(enemies[0].hp,100-3*damage);
    stepTo(b,11);assert(b.charge[0]>initialCharge);
});

test('split opens exactly three target trajectories and the burst counter increments once',()=>{
    const {b,ledger}=fixture(village(true),[100,100,100,100],true);
    const events=stepTo(b,10);
    assert.deepEqual(events.map(e=>[e.shot.tick,e.target]),[
        [0,0],[0,1],[0,2],[5,0],[5,1],[5,2],[10,0],[10,1],[10,2]
    ]);
    assert.equal(ledger.peaBursts,1);
    assert.equal(events.filter(e=>e.shot.peaBurst).length,1);
    assert.equal(b.enemies.find(e=>e.seq===3).hp,100);
});

test('a killed target does not retarget empty follow-ups or produce extra hit effects or kills',()=>{
    const {b,ledger,enemies}=fixture(village(true),[1,100]);
    const events=stepTo(b,10);
    assert.deepEqual(events.map(e=>[e.target,e.hurt.length,!!e.shot.missed]),[[0,1,false],[0,0,true],[0,0,true]]);
    assert.equal(ledger.totalKills,1);
    assert.equal(enemies[1].hp,100);
    const f=new CombatPresentation(), motion=new ProjectileMotion();
    f.sync(b,events);motion.update(b,undefined,undefined,undefined,f);
    b.tick+=30;f.advance(.55);motion.update(b,undefined,undefined,undefined,f);
    assert(motion.poses.filter(p=>p.shot.missed).every(p=>!p.impactFrame&&!p.contact));
});

test('fresh replays reproduce the roll and deferred shots without mutating the saved wave',()=>{
    const state=village(true), snapshot=JSON.stringify(state);
    const a=fixture(state,[100,100]),b=fixture(JSON.parse(snapshot),[100,100]);
    assert.deepEqual(stepTo(a.b,35),stepTo(b.b,35));
    assert.equal(JSON.stringify(state),snapshot);
});
