const {test}=require('node:test'), assert=require('node:assert/strict'),path=require('node:path');
const build=process.env.DAIDAI_TEST_BUILD;
const {ENEMIES,BOSS_ROTATION,BUTTON_RABBIT_KIND,NANLOU_BOSS}=require(path.join(build,'config/EnemyConfig'));
const {createGame,applyCommand}=require(path.join(build,'game/VillageRules'));
const {generateWave}=require(path.join(build,'game/WaveGenerator'));
const {BattleSimulation}=require(path.join(build,'game/BattleSimulation'));
const {SaveStore}=require(path.join(build,'storage/SaveStore'));
const {ResourcePreparation}=require(path.join(build,'platform/ResourcePreparation'));
test('five ordinary silhouettes and five bosses; first five boss nights show every boss in order',()=>{
 assert.equal(Object.values(ENEMIES).filter(e=>!e.boss&&e.weight>0).length,5);assert.equal(Object.values(ENEMIES).filter(e=>e.boss).length,5);
 const s=createGame(12),seen=[];
 for(let day=1;day<=120;day++) {s.day=day;const family=s.rng.family,w=generateWave(s);assert.equal(s.rng.family,family);
  assert(w.entries.every(e=>e.kind!==BUTTON_RABBIT_KIND&&Number.isInteger(e.appearanceSeed)&&e.appearanceSeed>=0&&e.appearanceSeed<=0xffffffff));
  const bosses=w.entries.filter(e=>ENEMIES[e.kind].boss);assert.equal(bosses.length,day%12===0?1:0);
  if(bosses.length)seen.push(bosses[0].kind);assert.equal(w.entries.reduce((n,e)=>n+ENEMIES[e.kind].cost,0),w.budget);
 }
 assert.deepEqual(seen,[...BOSS_ROTATION,...BOSS_ROTATION]);
});
test('changing every appearance seed cannot change combat or consume family/world RNG',()=>{
 const a=createGame(84);a.day=12;a.completed=11;a.wave=generateWave(a);applyCommand(a,{type:'NIGHT'});
 const b=JSON.parse(JSON.stringify(a));b.wave.entries.forEach((e,i)=>e.appearanceSeed=i);const x=new BattleSimulation(a),y=new BattleSimulation(b);
 const outcome=z=>({tick:z.tick,gate:z.gate,outcome:z.outcome,shots:z.shots,enemies:z.enemies.map(({appearanceSeed,...e})=>e)});
 for(let i=0;i<10000&&!x.outcome;i++){x.step();y.step();assert.deepEqual(outcome(x),outcome(y));}
 assert(x.outcome);assert.deepEqual(x.base.rng,y.base.rng);
});
test('saved night and chief summons replay identical appearances',()=>{
 const s=createGame(15);s.day=12;s.completed=11;s.legacy.bestNight=11;s.wave=generateWave(s);s.gate=200;applyCommand(s,{type:'NIGHT'});
 delete s.night.nanlouBossRules;
 const values=new Map(),port={read:k=>values.get(k)||null,write:(k,v)=>values.set(k,v)};const store=new SaveStore(port);store.inspect();store.prepare(s);store.commit();
 const loaded=new SaveStore(port).inspect();assert.equal(loaded.kind,'ready');assert.deepEqual(loaded.state.wave,s.wave);
 const a=new BattleSimulation(s),b=new BattleSimulation(loaded.state);let sawSummon=false;
 for(let i=0;i<10000&&!a.outcome;i++){a.step();b.step();assert.deepEqual(a.enemies,b.enemies);if(a.enemies.some(e=>e.summoned))sawSummon=true;}
 // A no-tower wave may breach before the chief's first summon; independently isolate the same saved chief for its full quota.
 for(const battle of [a,b]){battle.outcome=null;battle.gate=100000;battle.enemies=[];battle.cursor=battle.base.wave.entries.length;battle.queued=[];battle.base.towers.forEach(t=>{t.kind=null;t.operator=null;});battle.hero=null;battle.spawn('enemy_chief',0,123);}
 const nextSeq=a.seq;
 for(let i=0;i<260;i++){a.step();b.step();assert.deepEqual(a.enemies,b.enemies);if(a.enemies.some(e=>e.summoned))sawSummon=true;}
 assert(sawSummon);assert.equal(a.seq-nextSeq,4);
});
test('Nanlou holds an interrupted throw, lands distinct rabbits, and cannot end the night with dolls airborne',()=>{
 const {RULE}=require(path.join(build,'config/RuleConfig'));
 const s=createGame(15);s.day=12;s.completed=11;s.legacy.bestNight=11;s.wave=generateWave(s);s.wave.affix='NONE';applyCommand(s,{type:'NIGHT'});
 assert.equal(s.night.nanlouBossRules,NANLOU_BOSS.rule);
 const battles=[s,structuredClone(s)].map(state=>new BattleSimulation(state));
 for(const battle of battles){
  battle.cursor=battle.base.wave.entries.length;
  for(const tower of battle.base.towers)Object.assign(tower,{kind:null,level:0,operator:null});
  battle.spawn(NANLOU_BOSS.kind,100,123);
  assert.equal(battle.enemies[0].hp,3400);
  assert.equal(battle.enemies[0].speed*battle.normalPace,18);
 }
 const [a,b]=battles, boss=a.enemies[0];
 const step=()=>{a.step();b.step();assert.deepEqual(a.enemies,b.enemies);assert.deepEqual(a.nanlouToss.flights,b.nanlouToss.flights);};
 for(let i=0;i<70;i++)step();
 const age=boss.nanlou.cast.elapsed, progress=boss.progress;
 for(const battle of battles)battle.enemies[0].paralyzedUntil=battle.tick+24;
 for(let i=0;i<24;i++)step();
 assert.equal(boss.nanlou.cast.elapsed,age);assert.equal(boss.progress,progress);
 assert.equal(a.nanlouToss.flights.length,0);
 while(a.nanlouToss.flights.length<2&&a.tick<190)step();
 assert.equal(a.nanlouToss.flights.length,2);
 assert.notEqual(a.nanlouToss.flights[0].to.x,a.nanlouToss.flights[1].to.x);
 assert(!a.enemies.some(e=>e.kind===BUTTON_RABBIT_KIND));
 for(const battle of battles)battle.enemies[0].hp=0;
 step();assert.equal(a.pendingCount,2);assert.equal(a.outcome,null);
 while(a.nanlouToss.flights.length&&a.tick<230)step();
 assert.equal(a.enemies.length,2);
 assert(a.enemies.every(e=>e.kind===BUTTON_RABBIT_KIND&&e.maxHp===88));
 assert.notEqual(a.enemies[0].roadLane,a.enemies[1].roadLane);
 const frog=new BattleSimulation(s);frog.spawn('enemy_runner',100,123);
 assert.equal(a.enemies[0].speed,frog.enemies[0].speed);
 const until=a.enemies[1].rabbitLandingThrough;
 assert(until-a.enemies[1].born>=Math.round((NANLOU_BOSS.land+NANLOU_BOSS.bounce)*a.normalPace/RULE.step));
 const near=new BattleSimulation(s);near.cursor=near.base.wave.entries.length;near.spawn(NANLOU_BOSS.kind,near.road.length-35,123);
 const closeBoss=near.enemies[0];
 for(const tower of near.base.towers)Object.assign(tower,{kind:null,level:0,operator:null});
 for(let i=0;i<130&&!near.outcome;i++)near.step();
 assert.equal(near.nanlouToss.flights.length,0);assert(!closeBoss.nanlou.cast);
});
test('presentation programming error remains the original error, never a retryable download failure',async()=>{
 const r=new ResourcePreparation({download:async()=>{},decode:async()=>{}}),error=new Error('broken UI');r.changed=()=>{throw error;};
 await assert.rejects(r.ensure('village'),e=>e===error);assert.notEqual(r.states.village.phase,'FAILED');r.destroy();
});
