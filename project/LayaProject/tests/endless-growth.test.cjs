const {test}=require('node:test'), assert=require('node:assert/strict'), path=require('node:path');
const read=file=>require(path.join(process.env.DAIDAI_TEST_BUILD,file));
const {createGame,applyCommand}=read('game/VillageRules');
const {RULE,ENEMIES}=read('game/GameConfig');
const {validateState}=read('storage/StateValidation');
const {SaveStore}=read('storage/SaveStore');
const {generateWave}=read('game/WaveGenerator');
const {waveDifficulty}=read('game/WaveDifficulty');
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
 const s=createGame(7);applyCommand(s,{type:'NIGHT'});s.towers.forEach(t=>{t.kind=null;t.level=0;});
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
test('only learned tactics are visible even after hundreds of wins',()=>{
 const s=createGame(7), ids=TACTICS.map(t=>t.id);
 for(const wins of [0, 5, 45, 500]){s.completed=wins;assert.equal(ids.filter(id=>tacticRevealed(s,id)).length,0);}
 s.completed=0;s.tactics.learned.push(ids[3]);assert(tacticRevealed(s,ids[3]));assert(!tacticRevealed(s,ids[2]));
});
