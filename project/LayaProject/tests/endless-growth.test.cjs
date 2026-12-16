const {test}=require('node:test'), assert=require('node:assert/strict'), path=require('node:path');
const read=file=>require(path.join(process.env.DAIDAI_TEST_BUILD,file));
const {createGame,applyCommand,capacity,economy,finishNight}=read('game/VillageRules');
const {RULE,ENEMIES}=read('game/GameConfig');
const {residentialCost,sewingSlots}=read('game/Growth');
const {validateState}=read('storage/StateValidation');
const {SaveStore}=read('storage/SaveStore');
const {VisibleResidents}=read('view/VisibleResidents');
const {VillagerMotion}=read('view/VillagerMotion');
const {generateWave}=read('game/WaveGenerator');
const {waveDifficulty}=read('game/WaveDifficulty');
const { STRAIGHT_PADS }=read('config/StraightRoadConfig');
const {BattleSimulation}=read('game/BattleSimulation');
const {tacticRevealed}=read('game/Tactics');
const {TACTICS}=read('config/TacticConfig');
const {BOSS_INTERVAL_NIGHTS,BOSS_ROTATION,ENDLESS_ENEMY_HEALTH,endlessEnemyMaxHp}=read('config/EnemyConfig');

test('new nights raise enemy health by stage while a saved night replays its original health',()=>{
 const day=72,s=createGame(7);
 s.day=day;s.completed=s.legacy.bestNight=day-1;s.wave=generateWave(s);
 s.wave.affix='FAST';
 applyCommand(s,{type:'NIGHT'});
 assert.equal(s.night.enemyHealthGrowth,ENDLESS_ENEMY_HEALTH.rule);
 // Isolate the independently versioned enemy-growth rule from the latest boss rules.
 delete s.night.nanlouBossRules;
 const previous=structuredClone(s);delete previous.night.enemyHealthGrowth;
 const values=new Map(),port={read:key=>values.get(key)??null,write:(key,v)=>values.set(key,v)};
 const store=new SaveStore(port);store.inspect();store.prepare(previous);store.commit();
 const restored=new SaveStore(port).inspect().state;
 assert.equal(restored.night.enemyHealthGrowth,undefined);
 for(const kind of ['enemy_raider','enemy_chief']){
  const current=new BattleSimulation(s),old=new BattleSimulation(restored);
  current.spawn(kind,0,0);old.spawn(kind,0,0);
  assert.equal(current.enemies[0].maxHp,endlessEnemyMaxHp(kind,day,.88));
  assert(current.enemies[0].maxHp>old.enemies[0].maxHp);
  assert.equal(current.enemies[0].speed,old.enemies[0].speed);
 }
 const bad=structuredClone(s);bad.night.enemyHealthGrowth='UNKNOWN';
 assert.throws(()=>validateState(bad),/本场敌人生命成长规则无效/);
 store.prepare(s);store.commit();
 const resumed=new SaveStore(port).inspect().state;
 assert.equal(resumed.night.enemyHealthGrowth,ENDLESS_ENEMY_HEALTH.rule);
});

test('debut health matches the previous night rules and growth continues past the last stage',()=>{
 for(const [kind,spec] of Object.entries(ENEMIES)){
  if(!spec.weight&&!spec.boss)continue;
  const day=spec.boss?(BOSS_ROTATION.indexOf(kind)+1)*BOSS_INTERVAL_NIGHTS:spec.unlock;
  const s=createGame(7);s.day=day;s.completed=s.legacy.bestNight=day-1;s.wave=generateWave(s);s.wave.affix='NONE';
  applyCommand(s,{type:'NIGHT'});delete s.night.enemyHealthGrowth;delete s.night.nanlouBossRules;
  const old=new BattleSimulation(s);old.spawn(kind,0,0);
  assert.equal(endlessEnemyMaxHp(kind,day,1),old.enemies[0].maxHp);
 }
 const hp=day=>endlessEnemyMaxHp('enemy_raider',day,1);
 let last=hp(1);
 for(const day of [12,13,24,25,60,61,120,121,200,201,300,1000,10000,1000000]){
  const next=hp(day);
  assert(Number.isSafeInteger(next)&&next>last);
  last=next;
 }
 const rate=day=>hp(day)/hp(day-1)-1;
 assert(rate(60)>rate(61)&&rate(120)>rate(121)&&rate(121)>rate(300));
});

test('grouped waves stagger their three arrivals within the existing wave window',()=>{
 const {WAVE}=read('config/DefenseConfig');
 const candidates=Array.from({length:40},(_,i)=>{
  const s=createGame(i+1);s.day=12;s.completed=11;s.tier=3;return generateWave(s);
 });
 const wave=candidates.find(w=>w.affix==='GROUP');
 assert(wave);
 const ticks=wave.entries.map(entry=>entry.tick);
 const expected=waveDifficulty(12,wave.rhythm).spawnTicks;
 assert.equal(ticks[0],0);assert.equal(ticks.at(-1),expected);
 assert(ticks.every((t,i)=>!i||t>ticks[i-1]));
 assert(ticks[WAVE.groupSize]-ticks[WAVE.groupSize-1]>ticks[1]-ticks[0]);
 assert.equal(wave.entries.filter(e=>ENEMIES[e.kind].boss).length,1);
});

function population(count=107) {
 const s=createGame(7), templates=s.people;
 s.houses=100;s.factory.level=52;s.families=[];
 s.people=Array.from({length:count},(_,i)=>({...structuredClone(templates[i%templates.length]),id:`${s.run}:${i+1}`,job:'SEWING'}));
 s.nextPerson=count+1;s.coins=500;return s;
}
test('residential expansion ends at capacity 107 with one exact coin payment each',()=>{
 const s=createGame(7);assert.equal(s.houses,1);assert.equal(capacity(s),8);
 for(let level=1;level<100;level++){
  const cost=residentialCost(level);s.coins=cost.coins;
  applyCommand(s,{type:'BUILD',kind:'HOUSE'});assert.equal(s.houses,level+1);assert.equal(capacity(s),8+level);assert.equal(s.coins,0);
 }
 assert.equal(s.people.length,6);assert.equal(capacity(s),107);
 s.coins=1000000;const before=JSON.stringify(s);
 assert.throws(()=>applyCommand(s,{type:'BUILD',kind:'HOUSE'}));assert.equal(JSON.stringify(s),before);validateState(s);
});
test('full population saves, settles coins and ages all adults even if only a subset is displayed',()=>{
 const s=population(),selection=new VisibleResidents();validateState(s);
 const original=JSON.stringify(s),shown=selection.select(s,s.towers,[]);
 assert(shown.length<=20);assert.equal(JSON.stringify(s),original);assert.equal(sewingSlots(s.factory.level),107);
 const production=economy(s);
 assert.equal(production.sewing,20);
 const values=new Map(),port={read:k=>values.get(k)??null,write:(k,v)=>values.set(k,v)};
 const save=new SaveStore(port);save.inspect();save.prepare(s);save.commit();assert.equal(new SaveStore(port).inspect().state.people.length,107);
 const coins=s.coins,nights=new Map(s.people.map(p=>[p.id,p.nights]));
 applyCommand(s,{type:'NIGHT'});assert.equal(s.coins,coins);
 finishNight(s,s.gate,s.towers.map(t=>t.operator));assert.equal(s.coins,coins+Math.floor(production.total*1.5));
 assert.equal(s.people.length,107);for(const p of s.people)assert.equal(p.nights,nights.get(p.id)-1);validateState(s);
});
test('display selection remains bounded and stable through population and day/night changes',()=>{
 const s=population(),motion=new VillagerMotion();const before=JSON.stringify(s);
 motion.sync(s,s.towers);const ids=motion.visiblePeople.map(p=>p.id);motion.sync(s,s.towers);assert.deepEqual(motion.visiblePeople.map(p=>p.id),ids);
 for(let i=0;i<20;i++){s.phase=i%2?'DAY':'NIGHT';motion.sync(s,s.towers);motion.update(.1);assert(motion.count<=20);assert.equal(s.people.length,107);}
 s.phase='DAY';assert.equal(JSON.stringify(s),before);
 const worker=s.people[100];
 const selector=new VisibleResidents();
 assert(!selector.select(s,s.towers,[],worker.id).includes(worker));
 assert(selector.select(s,s.towers,[worker.id]).includes(worker));
});
test('children and elders use separate village slots and a newly grown adult waits for a vacancy',()=>{
 const s=population(12),motion=new VillagerMotion();
 s.people.forEach(p=>p.job='WAITING');
 const child=s.people[0],elder=s.people[1];
 Object.assign(child,{adult:false,growth:1}); Object.assign(elder,{nights:0,elderNights:4});
 const shownAdults=()=>motion.visiblePeople.filter(p=>p.adult&&p.nights>0);
 motion.sync(s,s.towers);
 const adults=shownAdults();
 assert.equal(adults.length,5);assert(motion.visiblePeople.includes(child));assert(motion.visiblePeople.includes(elder));
 child.adult=true;motion.sync(s,s.towers);
 assert.deepEqual(shownAdults(),adults);assert(!motion.visiblePeople.includes(child));
 s.people.splice(s.people.indexOf(adults[0]),1);motion.sync(s,s.towers);
 assert.equal(shownAdults().length,5);assert(motion.visiblePeople.includes(child));
 assert(motion.visiblePeople.includes(elder));
});
test('weddings remain recorded when factory employees and off-map residents do not attend the animation',()=>{
 const s=createGame(7);s.families=[];
 s.people.forEach((p,i)=>p.job=i===3?'SEWING':'WAITING');
 s.people.splice(4,0,{...structuredClone(s.people[0]),id:`${s.run}:20`});
 const pairs=[[s.people[0],s.people[1]],[s.people[2],s.people[3]],[s.people[5],s.people[6]]];
 const motion=new VillagerMotion();motion.sync(s,s.towers);
 for(const [a,b] of pairs)applyCommand(s,{type:'FAMILY',a:a.id,b:b.id});
 motion.sync(s,s.towers);
 const celebrated=new Set();
 for(let i=0;i<2400;i++){
  if(motion.update(.1))motion.sync(s,s.towers);
  assert.equal(motion.visiblePeople.length,5);
  if (motion.visiblePeople.includes(s.people[3])) assert.equal(motion.get(s.people[3].id).heartElapsed,null);
  for(const p of motion.visiblePeople)if(motion.get(p.id).heartElapsed!==null)celebrated.add(p.id);
 }
 assert.deepEqual(celebrated,new Set(pairs[0].map(p=>p.id)));assert.equal(s.families.length,3);
});
test('eight pads start with two towers and the last can be staffed without taking the patrol captain',()=>{
 const s=createGame(7);assert.equal(STRAIGHT_PADS.length,8);assert.equal(s.towers.length,STRAIGHT_PADS.length);assert.equal(s.towers.filter(t=>t.kind).length,2);
 const captain=s.patrol.captain;
 s.houses=3;s.coins=500;for(let i=2;i<STRAIGHT_PADS.length;i++)applyCommand(s,{type:'TOWER',index:i,kind:'ARROW'});
 assert(s.towers.every(t=>t.kind));assert.equal(s.towers.at(-1).operator,null);
 const operator=s.towers[2].operator;applyCommand(s,{type:'OPERATOR',index:7,id:operator});
 assert.equal(s.towers.at(-1).operator,operator);assert.equal(s.towers[2].operator,null);assert.equal(s.patrol.captain,captain);
 assert.equal(new Set(s.towers.flatMap(t=>t.operator?[t.operator]:[])).size,5);validateState(s);
 const b=structuredClone(s);b.towers.pop();assert.throws(()=>validateState(b));
});
test('extended batches keep growing and new waves do not wait at the legacy field limit',()=>{
 const {WAVE}=read('config/DefenseConfig');
 const counts=[];
 for(const day of [1,13,37,73,301,10001]){
  const s=createGame(7);s.day=day;s.completed=day-1;s.legacy.bestNight=s.completed;s.tier=3;s.wave=generateWave(s);
  const expected=waveDifficulty(day,s.wave.rhythm);
  assert.equal(s.wave.entries.length,expected.count);assert.equal(s.wave.entries.at(-1).tick,expected.spawnTicks);
  validateState(s);counts.push(s.wave.entries.length);
 }
 const historical=createGame(7);delete historical.wave.rhythm;historical.wave.entries.at(-1).tick=WAVE.spawnWindowTicks.maximum+1;
 assert.throws(()=>validateState(historical));
 assert.equal(counts[0],52);assert(counts[3]>counts[0]*2);assert(counts.at(-1)>5000);
 const s=createGame(7);applyCommand(s,{type:'NIGHT'});s.towers.forEach(t=>{t.kind=null;t.level=0;t.operator=null;});
 const allAtOnce=96;
 s.wave.entries=Array.from({length:allAtOnce},(_,i)=>({kind:'enemy_raider',tick:0,appearanceSeed:i}));
 s.wave.budget=allAtOnce*ENEMIES.enemy_raider.cost;
 const b=new BattleSimulation(s);b.step();
 assert.equal(b.enemies.length,allAtOnce);assert.equal(b.pendingCount,0);assert.equal(b.outcome,null);
 assert.deepEqual(b.enemies.map(enemy=>enemy.appearanceSeed),s.wave.entries.map(entry=>entry.appearanceSeed));
 delete s.wave.rhythm;
 s.wave.ordinaryHealthPercent=WAVE.legacyOrdinaryHealth[0];
 const old=new BattleSimulation(s);let emitted=0;
 while(old.pendingCount){old.step();assert(old.enemies.length<=RULE.legacyEnemyCap);emitted+=old.enemies.length;old.enemies=[];}
 assert.equal(emitted,allAtOnce);old.step();assert.equal(old.outcome,'WIN');
});
test('skills are revealed every five wins, while inherited skills stay visible',()=>{
 const s=createGame(7), ids=TACTICS.map(t=>t.id);
 for(const [wins,count]of [[0,1],[4,1],[5,2],[9,2],[10,3],[14,3],[15,4],[19,4],[20,5],[24,5],[25,6],[29,6],[30,7],[34,7],[35,8],[39,8],[40,9],[44,9],[45,10]]){s.completed=wins;assert.equal(ids.filter(id=>tacticRevealed(s,id)).length,count);}
 s.completed=0;s.tactics.learned.push(ids[3]);assert(tacticRevealed(s,ids[3]));assert(!tacticRevealed(s,ids[2]));
});
