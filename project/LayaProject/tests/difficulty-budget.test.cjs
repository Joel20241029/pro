const { createLegacyHeroVillage } = require('./helpers/legacy-hero-village.cjs');
const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const root=process.env.DAIDAI_TEST_BUILD;
const {createGame,applyCommand}=require(path.join(root,'game/VillageRules'));
const {generateWave}=require(path.join(root,'game/WaveGenerator'));
const {BattleSimulation,PATH_LENGTH}=require(path.join(root,'game/BattleSimulation'));
const {validateState}=require(path.join(root,'storage/StateValidation'));
const {SaveStore}=require(path.join(root,'storage/SaveStore'));
const {ENEMIES,RULE}=require(path.join(root,'game/GameConfig'));
const {enemyPower}=require(path.join(root,'game/Growth'));
const {waveArrivalTick,waveDifficulty}=require(path.join(root,'game/WaveDifficulty'));
const {expandedOrdinaryHealth,FIXED_NIGHT,WAVE,WAVE_PROGRESSION,WAVE_RHYTHM}=require(path.join(root,'config/DefenseConfig'));
const {HERO}=require(path.join(root,'config/HeroConfig'));
test('fixed highest challenge at yearly boundaries can save, load, replay and end within enemy limits',()=>{
 for(const seed of [1,7,123])for(const day of [1,12,13,24,25,36,300,2999,3000]){
  const s=createGame(seed);Object.assign(s,{day,completed:day-1});s.legacy.bestNight=day-1;s.wave=generateWave(s);
  assert.equal(s.tier,RULE.maxTier);assert.equal(s.wave.tier,RULE.maxTier);
  validateState(s);assert.equal(s.wave.entries.length,waveDifficulty(day,s.wave.rhythm).count);applyCommand(s,{type:'NIGHT'});
  const values=new Map(),port={read:k=>values.get(k)||null,write:(k,v)=>values.set(k,v)};
  const store=new SaveStore(port);store.inspect();store.prepare(s);store.commit();const loaded=new SaveStore(port).inspect();
  assert.equal(loaded.kind,'ready');const a=new BattleSimulation(s),b=new BattleSimulation(loaded.state);
  let cursor=0;
  while(!a.outcome&&a.tick<12000){const tick=a.tick;a.step();b.step();
   while(cursor<a.base.wave.entries.length&&a.base.wave.entries[cursor].tick<=tick)cursor++;
   assert.equal(a.pendingCount,a.base.wave.entries.length-cursor+(a.nanlouToss?.flights.length??0));
  }
  assert(a.outcome);assert.deepEqual([a.outcome,a.gate,a.tick],[b.outcome,b.gate,b.tick]);
 }
});
test('historical fixed first night has 51 raiders with 47 health and is winnable using the starting defenses',()=>{
 for(let seed=1;seed<=20;seed++){
  const s=createLegacyHeroVillage(seed);s.wave=generateWave(s,WAVE_RHYTHM.fixed);assert.equal(s.wave.entries.length,51);assert(s.wave.entries.every(e=>e.kind==='enemy_raider'));
  applyCommand(s,{type:'NIGHT'});const b=new BattleSimulation(s);
  b.step();assert(b.hero);assert.equal(b.enemies[0].maxHp,47);
  while(!b.outcome&&b.tick<12000)b.step();assert.equal(b.outcome,'WIN');assert.equal(b.gate,s.gate);
 }
});
test('the current opening is survivable with the initial towers and later arrival windows lengthen',()=>{
 const rhythm=WAVE_RHYTHM.rebalanced;
 for(let seed=1;seed<=8;seed++){
  const s=createGame(seed);
  assert.equal(s.wave.rhythm,rhythm);assert.equal(s.wave.entries.length,52);
  applyCommand(s,{type:'NIGHT'});const b=new BattleSimulation(s);
  const limit=s.wave.entries.at(-1).tick+1200;
  while(!b.outcome&&b.tick<limit)b.step();
  assert.equal(b.outcome,'WIN');assert(b.gate>0);
 }
 const nights=[1,2,3,4,6,11,12,13,24,36,60,120,200,300];
 const windows=nights.map(day=>waveDifficulty(day,rhythm).spawnTicks);
 assert(windows.every((ticks,i)=>!i||ticks>windows[i-1]));
});
test('only newly planned nights spread arrivals progressively during the first six nights',()=>{
 const newTicks=[1288,1428,1574,1726,1882,2044,2094],previousTicks=[1288,1322,1358,1392,1426,1460,1494];
 for(let day=1;day<=newTicks.length;day++){
  const s=createGame(7);s.day=day;const wave=generateWave(s,WAVE_RHYTHM.fixed);
  assert.equal(wave.rhythm,WAVE_RHYTHM.fixed);
  assert.equal(wave.entries.at(-1).tick,newTicks[day-1]);
  assert.equal(waveDifficulty(day,WAVE_RHYTHM.extended).spawnTicks,previousTicks[day-1]);
  assert.equal(wave.entries.length,waveDifficulty(day,WAVE_RHYTHM.extended).count);
 }
});
test('reinforced health grows by night after rounding and historical rules keep their original multipliers',()=>{
 function roundTrip(state){
  const entries=new Map(),port={read:k=>entries.get(k)||null,write:(k,v)=>entries.set(k,v)};
  const store=new SaveStore(port);store.inspect();store.prepare(state);store.commit();
  const loaded=new SaveStore(port).inspect();assert.equal(loaded.kind,'ready');
  assert.deepEqual(loaded.state.wave,state.wave);
  return loaded.state;
 }
 for(const [day,band] of [[1,0],[8,0],[9,1],[12,1]]){
  const fresh=createLegacyHeroVillage(15);fresh.day=day;fresh.completed=fresh.legacy.bestNight=day-1;fresh.wave=generateWave(fresh,WAVE_RHYTHM.fixed);
  fresh.wave.affix="NONE";
  const savedWave=rhythm=>{
   const historical=structuredClone(fresh), plan=waveDifficulty(day,rhythm);
   historical.wave.rhythm=rhythm;
   historical.wave.entries.forEach((e,i,all)=>{e.tick=Math.floor(waveArrivalTick(i,all.length,plan.baseSpawnTicks))*plan.arrivalScale;});
   return historical;
  };
  const lastNightly=savedWave(WAVE_RHYTHM.nightly), extended=savedWave(WAVE_RHYTHM.extended);
  const dense=structuredClone(lastNightly), previous=structuredClone(lastNightly);
  delete dense.wave.rhythm;delete previous.wave.rhythm;
  applyCommand(lastNightly,{type:'NIGHT'});
  assert.equal(roundTrip(lastNightly).wave.entries.at(-1).tick,waveDifficulty(day,WAVE_RHYTHM.nightly).spawnTicks);
  dense.wave.ordinaryHealthPercent=WAVE.ordinaryHealth[band];
  previous.wave.ordinaryHealthPercent=WAVE.legacyOrdinaryHealth[band];
  assert.equal(fresh.wave.ordinaryHealthPercent,WAVE_PROGRESSION.ordinaryHealthPercent);
  for(const invalid of [undefined,62,100,106]){
   const malformed=structuredClone(fresh);malformed.wave.ordinaryHealthPercent=invalid;
   assert.throws(()=>validateState(malformed),/波次生命倍率不合法/);
  }
  const unknown=structuredClone(fresh);unknown.wave.rhythm='UNKNOWN';
  assert.throws(()=>validateState(unknown),/波次难度规则无效/);
  for(const state of [fresh,dense,previous,extended]){
   applyCommand(state,{type:'NIGHT'});
   if(state!==fresh){delete state.night.activeHero;delete state.night.reinforcedEnemies;}
  }
  for(const kind of ['enemy_raider','enemy_chief']){
   const hp=[],damage=[],speeds=[], data=ENEMIES[kind], difficulty=waveDifficulty(day);
   for(const state of [fresh,dense,previous,extended]){
    const b=new BattleSimulation(roundTrip(state));b.cursor=state.wave.entries.length;
    b.spawn(kind,b.road.length-.1,1);hp.push(b.enemies[0].maxHp);speeds.push(b.enemies[0].speed);
    b.step();damage.push(state.gate-b.gate);
   }
   const scale = data.boss ? 1 : WAVE.ordinaryGateScale;
   const baseHp=Math.ceil(data.hp*(data.boss?1:FIXED_NIGHT.raiderHealth)*(data.boss?difficulty.bossHealth:difficulty.health)*(data.boss?1:.7*(1+HERO.ordinaryHealthBonus)));
   assert.equal(hp[0],Math.round(baseHp*(129+day)/100));
   assert.equal(speeds[0],data.speed*FIXED_NIGHT.enemySpeed*difficulty.speed);
   assert.equal(damage[0],Math.ceil(data.gate*(data.boss?1:scale*FIXED_NIGHT.ordinaryGateDamage)*difficulty.gate));
   assert.equal(hp[3],Math.ceil(data.hp*(data.boss?difficulty.bossHealth:difficulty.health)*(data.boss?1:.7)));
   assert.equal(speeds[3],data.speed*difficulty.speed);
   assert.equal(damage[3],Math.ceil(data.gate*scale*difficulty.gate));
   assert.equal(hp[1],Math.ceil(data.hp*enemyPower(day)*(data.boss?1:WAVE.ordinaryHealth[band]/100)));
   assert.equal(hp[2],Math.ceil(data.hp*enemyPower(day)*(data.boss?1:WAVE.legacyOrdinaryHealth[band]/100)));
   assert.equal(damage[1],Math.ceil(data.gate*scale*enemyPower(day)));
   assert.equal(damage[2],Math.ceil(data.gate*enemyPower(day)));
  }
 }
});
test('every night increases the enemy budget without a fixed count cap or extra annual bosses',()=>{
 for (const [day,count] of [[1,51],[2,54],[3,57],[4,60],[5,63],[12,84],[60,190],[120,250],[300,430],[1000,1130],[3000,3130]]) {
  const s=createGame(7); s.day=day; s.completed=s.legacy.bestNight=day-1; s.wave=generateWave(s);
  assert.equal(s.wave.entries.length,waveDifficulty(day,s.wave.rhythm).count);
  assert(s.wave.entries.length>count);
  assert.equal(s.wave.entries.filter(e=>ENEMIES[e.kind].boss).length,day%12===0?1:0);
  assert.equal(s.wave.entries.at(-1).tick,waveDifficulty(day,s.wave.rhythm).spawnTicks);
  validateState(s);
 }
});
test('current saves reject lower difficulty and removed annual choice instead of silently migrating them',()=>{
 for(let tier=0;tier<RULE.maxTier;tier++){
  const s=createGame(1);s.tier=tier;s.wave=generateWave(s);assert.throws(()=>validateState(s));
 }
 const s=createGame(1);s.phase='DAWN';s.wave=null;s.choices=[{kind:'TIER'}];assert.throws(()=>validateState(s));
});

test('a late night consumes the entire extended plan with no fixed arrival cutoff',()=>{
 const s=createGame(71);
 s.day=301;s.completed=s.legacy.bestNight=300;s.wave=generateWave(s);
 assert(s.wave.entries.length>RULE.planCap);
 assert(s.wave.entries.at(-1).tick>WAVE.spawnWindowTicks.maximum);
 s.gateLevel=80;
 s.gate=require(path.join(root,'game/Growth')).gateCapacity(s);
 s.towers.forEach(t=>{if(t.kind)t.level=100;});
 validateState(s);applyCommand(s,{type:'NIGHT'});
 const b=new BattleSimulation(s);
 while(!b.outcome&&b.tick<s.wave.entries.at(-1).tick+1500)b.step();
 assert.equal(b.outcome,'WIN');assert.equal(b.pendingCount,0);
 assert(b.tick>s.wave.entries.at(-1).tick);
});

test('an already started paired wave retains its older headcount, deadline and stats',()=>{
 const s=createGame(71);s.day=60;s.completed=s.legacy.bestNight=59;
 const current=generateWave(s,WAVE_RHYTHM.straight), old=waveDifficulty(s.day,WAVE_RHYTHM.paired);
 s.wave={...current,affix:'NONE',rhythm:WAVE_RHYTHM.paired,entries:current.entries.slice(0,old.count).map((entry,i)=>({...entry,tick:Math.floor(i*old.spawnTicks/(old.count-1))}))};
 s.wave.entries[0].kind='enemy_raider';
 s.wave.budget=s.wave.entries.reduce((sum,e)=>sum+ENEMIES[e.kind].cost,0);
 validateState(s);applyCommand(s,{type:'NIGHT'});
 // This wave was started before automatic appointment, hero sorties and reinforced health.
 s.patrol.captain=null;delete s.night.patrolSquad;delete s.night.patrolSpin;delete s.night.patrolMode;delete s.night.patrolSpinEntry;
 delete s.night.activeHero;
 delete s.night.reinforcedEnemies;
 validateState(s);
 const b=new BattleSimulation(s);b.step();
 assert.equal(b.enemies[0].maxHp,Math.ceil(ENEMIES[s.wave.entries[0].kind].hp*(ENEMIES[s.wave.entries[0].kind].boss?old.bossHealth:old.health*.7)));
 assert.equal(s.wave.entries.length,189);assert.equal(s.wave.entries.at(-1).tick,966);
 assert.equal(current.entries.length,Math.round(190*1.42));assert.equal(current.entries.at(-1).tick,waveDifficulty(s.day,current.rhythm).spawnTicks);
 assert.equal(waveDifficulty(s.day,WAVE_RHYTHM.extended).spawnTicks,2416);
});

test('heavy ordinary health scaling survives removal of enemy armor', () => {
 const s=createLegacyHeroVillage(1);
 s.wave=generateWave(s,WAVE_RHYTHM.straight);s.wave.affix='NONE';
 applyCommand(s,{type:'NIGHT'});
 const b=new BattleSimulation(s), difficulty=waveDifficulty(s.day);
 for(const kind of ['enemy_runner','enemy_armored','enemy_boar','enemy_disruptor','enemy_commander']){
  b.spawn(kind,0,1);
  const data=ENEMIES[kind], heavy=['enemy_armored','enemy_boar','enemy_disruptor'].includes(kind);
  const hp=data.boss ? data.hp*difficulty.bossHealth : data.hp*FIXED_NIGHT.otherOrdinaryHealth*difficulty.health*
   (heavy?difficulty.heavyHealth:1)*s.wave.ordinaryHealthPercent/100*(1+HERO.ordinaryHealthBonus);
  const reinforced = Math.round(Math.ceil(hp) * 1.30);
  assert.equal(b.enemies.at(-1).maxHp, data.boss ? reinforced : Math.round(reinforced * expandedOrdinaryHealth(s.day)), kind);
 }
});

test('the annual summoner and its actual reinforcements use the same current health multiplier',()=>{
 const { STRAIGHT_PADS, STRAIGHT_ROAD_V2 } = require(path.join(root,'config/StraightRoadConfig'));
 for(const [day,percent] of [[12,141],[71,200],[300,200]]){
  const s=createGame(71);s.day=day;s.completed=s.legacy.bestNight=day-1;s.wave=generateWave(s,WAVE_RHYTHM.straight);
  delete s.towerLayout;
  while(s.towers.length<STRAIGHT_PADS.length)s.towers.push({kind:null,level:0,operator:null});
  s.wave.affix='STURDY';
  applyCommand(s,{type:'NIGHT'});
  s.night.roadVersion = STRAIGHT_ROAD_V2;
  const reinforced=new BattleSimulation(s);
  delete s.night.reinforcedEnemies;
  validateState(s);
  const original=new BattleSimulation(s);
  for(const b of [original,reinforced]){
   b.cursor=b.base.wave.entries.length;
   b.base.towers.forEach(t=>{t.operator=null;});
   b.spawn('enemy_chief',0,1);
   assert.equal(b.enemies[0].hp,b.enemies[0].maxHp);
   while(b.tick<=RULE.summonTicks[0])b.step();
   assert.deepEqual(b.enemies.map(e=>e.kind),['enemy_chief','enemy_raider','enemy_raider']);
   assert(b.enemies.slice(1).every(e=>e.hp===e.maxHp));
  }
  assert.deepEqual(reinforced.enemies.map(e=>e.maxHp),original.enemies.map(e=>Math.round(e.maxHp*percent/100)));
 }
});
