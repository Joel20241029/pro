const {test} = require('node:test');
const assert = require('node:assert/strict');
const read = file => require(require('node:path').join(process.env.DAIDAI_TEST_BUILD, file));
const {SPECIAL, SPECIAL_IDS, SPECIAL_NIGHTS} = read('config/SpecialNightConfig');
const {WIN_REWARD, NIGHT_PACE} = read('config/RuleConfig');
const {createGame, applyCommand, finishNight} = read('game/VillageRules');
const {nightVictoryReward} = read('game/VillageQueries');
const {prepareTestOpening, setTestWave} = read('game/TestTools');
const {specialWave, drawSpecial, specialTicks} = read('game/SpecialWave');
const {planVillageNight, generateWave} = read('game/WaveGenerator');
const {waveDifficulty} = read('game/WaveDifficulty');
const {BattleSimulation} = read('game/BattleSimulation');
const {DailyTaskCombat} = read('game/DailyTaskCombat');
const {GameSession} = read('game/GameSession');
const {SaveStore} = read('storage/SaveStore');
const {validateState} = read('storage/StateValidation');

function village(id, day = 28, seed = 3829) {
    const s = createGame(42);
    prepareTestOpening(s);
    setTestWave(s, day);
    s.legacy.lastRationDate = '2026-12-14';
    if (id) Object.assign(s.wave, specialWave(day, {id, seed, rule:SPECIAL.rule}, waveDifficulty(day, s.wave.rhythm)));
    validateState(s);
    return s;
}
function fight(id, day = 28, seed = 3829) {
    const s = village(id, day, seed);
    applyCommand(s, {type:'NIGHT'});
    validateState(s);
    return new BattleSimulation(s, new DailyTaskCombat(), true);
}
function run(b, ticks) { for (let i=0; i<ticks && !b.outcome; ++i) b.step(); }
function session(s) {
    const data = new Map();
    let fail = false;
    const port = {read: k=>data.get(k)??null,write(k,v){ if(fail)throw Error('save interrupted'); data.set(k,v); }};
    const store = new SaveStore(port);
    store.inspect(); store.prepare(s,'NORMAL',true); store.commit();
    const open = () => { const g=new GameSession(new SaveStore(port),()=>'2026-12-14');g.load();return g; };
    return {open, fail(v){fail=v;}};
}

test('special lottery keeps boss nights, first opening, gap, relative weights and replacement', () => {
    const s = village();
    const n = 50000, frequencies = {};
    let hits = 0;
    for(let seed=1;seed<=n;seed++){
        s.rng.world=seed;
        for(const day of [1,7,12,24,36,60,120]) {
            s.day=day; assert.equal(drawSpecial(s),undefined);
        }
        s.lastSpecialDay=25;
        for(const day of [26,27,28]) { s.day=day;assert.equal(drawSpecial(s),undefined); }
        s.day=29;
        const pick=drawSpecial(s);
        if(pick){ ++hits; frequencies[pick.id]=(frequencies[pick.id]||0)+1; }
        assert.equal(s.rng.world,seed);
    }
    assert(Math.abs(hits/n-.25)<.01);
    for(const id of SPECIAL_IDS) assert(Math.abs(frequencies[id]/hits-SPECIAL_NIGHTS[id].weight/100)<.015,id);
    delete s.lastSpecialDay;
    const available = new Set();
    for(let seed=1;seed<=1000;seed++){
        s.day=8;s.rng.world=seed;
        const picked=drawSpecial(s);if(picked)available.add(picked.id);
    }
    assert.deepEqual([...available].sort(),SPECIAL_IDS.filter(id=>SPECIAL_NIGHTS[id].first===8).sort());
});

test('dawn selects a reproducible wave without perturbing ordinary random streams, saved wave is checked',()=>{
    const s=village();
    while (!drawSpecial(s)) ++s.rng.world;
    const normal=structuredClone(s),again=structuredClone(s);
    generateWave(normal);
    s.phase='DAWN';s.wave=null;
    applyCommand(s,{type:'FINALIZE'});
    assert.deepEqual(s.wave,planVillageNight(again));
    assert.deepEqual(s.rng,normal.rng);
    assert(s.wave.special && s.wave.affix==='NONE');
    validateState(s);
    for(const bad of [{rule:'FUTURE'},{id:'UNKNOWN'},{seed:-1}]){
        const copy=structuredClone(s);Object.assign(copy.wave.special,bad);assert.throws(()=>validateState(copy));
    }
    const bad=structuredClone(s);bad.wave.entries[0].tick++;assert.throws(()=>validateState(bad));
    const old=village();assert.equal(session(old).open().state.wave.special,undefined);
});

test('special intro holds live inputs, respects pause and keeps the same plan across restart, retreat and cold start',()=>{
    const saved=session(village('RICH'));
    let game=saved.open();const wave=structuredClone(game.state.wave);
    game.command({type:'NIGHT'});game.update(.2);
    const remaining=game.specialIntroLeft;
    assert(remaining>0);assert.equal(game.battle.tick,0);assert(!game.canRingBell && !game.patrolDragReady);
    game.pause('USER');game.update(.2);assert.equal(game.specialIntroLeft,remaining);
    game.resume('USER');for(let i=0;i<10;i++)game.update(.2);
    assert(game.battle.tick>0);
    game=saved.open();assert.deepEqual(game.state.wave,wave);assert.equal(game.specialIntroLeft,SPECIAL.intro);
    game.pause('CHOICE');game.abandonNight('RESTART');
    assert.equal(game.battle.tick,0);assert.deepEqual(game.state.wave,wave);
    game.pause('CHOICE');game.abandonNight('VILLAGE');
    assert.equal(game.state.phase,'DAY');assert.deepEqual(game.state.wave,wave);
});

test('special victory bonus ignores stars, records gap on victory, never pays on defeat',()=>{
    for(const [id,pct] of [['LIGHTS',20],['HOLD',30],['TWINS',50],['RICH',100]]) {
        const s=village(id);applyCommand(s,{type:'NIGHT'});
        const raw=WIN_REWARD.base+WIN_REWARD.perWave*s.completed;
        const r=nightVictoryReward(s,s.gate,raw*2);
        assert.equal(r.special,Math.floor(raw*pct/100));
        assert.equal(r.total,s.night.reward.total+r.bonus+r.special);
        const lost=structuredClone(s),before=s.coins;
        finishNight(lost,0,raw);
        assert.equal(lost.coins,before);assert.equal(lost.lastSpecialDay,undefined);
        finishNight(s,s.gate,raw);
        assert.equal(s.lastSpecialDay,28);assert.equal(s.coins,before+r.total);
        validateState(s);assert.equal(drawSpecial(s),undefined);
    }
});

test('special bag earnings are paid once even when the victory write has to retry',()=>{
    const save=session(village('RICH')),game=save.open();
    game.command({type:'NIGHT'});
    const b=game.battle,before=game.state.coins;
    for(let n=0;n<9;n++)game.update(.2);
    b.cursor=b.base.wave.entries.length;
    for(const e of b.enemies)e.hp=0;
    save.fail(true);game.update(.1);
    assert.equal(b.outcome,'WIN');assert(game.saves.pending);assert.equal(game.state.coins,before);
    const reward=nightVictoryReward(b.base,b.gate,b.special.coins);
    save.fail(false);game.retry();
    assert.equal(game.state.coins,before+reward.total);assert.equal(save.open().state.coins,game.state.coins);
});

test('giant summons three packs on crossed thresholds, split tree produces seven and gate breaches do not split',()=>{
    const b=fight('GIANT');
    b.step();const giant=b.enemies[0];giant.hp=1;
    b.step();assert.equal(b.pendingCount,3*Math.ceil(b.waveDifficulty.count*SPECIAL.giant.batch));assert(giant.raging);
    const sp=fight('SPLIT');
    sp.base.wave.entries.length=1;
    for(const n of [1,2,4]){
        sp.step();assert.equal(sp.enemies.length,n);
        sp.enemies.forEach(e=>e.hp=0);sp.step();
    }
    assert.equal(sp.outcome,'WIN');assert.equal(sp.seq,7);
    const breach=fight('SPLIT');breach.base.wave.entries.length=1;
    breach.step();breach.enemies[0].progress=breach.road.length;breach.step();
    assert.equal(breach.pendingCount,0);assert.equal(breach.seq,1);
});

test('survival lasts 60 normal seconds even on an empty field and gate destruction on the deadline beats victory',()=>{
    for(const lose of [true,false]){
        const b=fight('HOLD');b.testGateInvulnerable=false;b.step();b.cursor=b.base.wave.entries.length;
        const foe=b.enemies[0];b.enemies=[];
        run(b,specialTicks(60)-2);assert.equal(b.outcome,null);
        if(lose){b.gate=1;foe.progress=b.road.length;b.enemies=[foe];}
        b.step();assert.equal(b.outcome,lose?'LOSE':'WIN');
    }
});

test('lights stop movement without stopping the simulation, race has a three second start and champions',()=>{
    const r=fight('RACE');run(r,specialTicks(3));assert.equal(r.enemies.length,0);
    r.step();assert(r.enemies.length>1);
    r.tick=r.special.lastStart;r.step();assert(r.enemies.some(e=>e.champion));
    const b=fight('LIGHTS');b.step();const e=b.enemies[0];
    b.tick=specialTicks(5);const p=e.progress;run(b,specialTicks(3));assert.equal(e.progress,p);
    b.step();assert(e.progress>p);
});

test('tour guide aura and stop, bag runner cannot damage the gate, bowling hits are unique per dash',()=>{
    const b=fight('TOUR');b.tick=b.base.wave.entries[Math.floor(b.base.wave.entries.length/3)].tick;
    b.step();const guide=b.special.tourGuide;assert(guide);assert(b.enemies.some(e=>e.escorted));
    guide.hp=0;b.step();const member=b.enemies[0],pos=member.progress;
    run(b,10);assert.equal(member.progress,pos);assert(!member.escorted);
    const bags=fight('RICH');bags.tick=bags.base.wave.entries[8].tick;bags.step();
    const runner=bags.enemies.find(e=>e.crossTicks!==undefined);assert(runner);
    bags.base.towers.forEach(t=>t.kind=null);
    const start=bags.gate;run(bags,specialTicks(SPECIAL.rich.cross));
    assert(runner.escaped);assert.equal(bags.gate,start);
    const bowl=fight('BOWLING');run(bowl,specialTicks(14));assert(bowl.special.hits>=8);
});

test('special twins choose distinct previously introduced bosses and never change regular boss rotation',()=>{
    for (let seed=1;seed<=20;seed++){
        const b=fight('TWINS',28,seed);
        const bosses=b.base.wave.entries.filter(e=>read('config/EnemyConfig').ENEMIES[e.kind].boss);
        assert.deepEqual(new Set(bosses.map(e=>e.kind)),new Set(['enemy_chief','enemy_commander']));
        assert(bosses[1].tick>bosses[0].tick);
    }
});

test('all ten plans replay deterministically to completion in fixed battle steps',()=>{
    for(const id of SPECIAL_IDS){
        const a=fight(id),b=fight(id);
        const summary=sim=>[sim.tick,sim.gate,sim.seq,sim.outcome,sim.special.hits,sim.special.coins];
        for(const sim of [a,b]) run(sim,specialTicks(210));
        assert.equal(a.outcome,'WIN',id);assert.deepEqual(summary(a),summary(b));
        assert(a.seq>0);
        if(id==='MIGRATION')assert.equal(a.seq,Math.round(a.waveDifficulty.count*2.5));
    }
});

test('引怪香不改今晚，预选不重复，保留首领夜，回档后第一个合格波次只用一次', () => {
    const {incenseDay,incenseChoices} = read('game/SpecialWave');
    for(const [now, special, expected] of [[7,undefined,8],[11,undefined,13],[8,'RACE',13],[14,'TOUR',18]]) {
        const s = village(special,now), f = session(s), g = f.open();
        g.villageItems.saveItems({monster_incense:2});
        const day=incenseDay(s), choices=incenseChoices(s);
        assert.equal(day,expected); assert.equal(new Set(choices).size,2);
        assert.deepEqual(choices,incenseChoices(f.open().state));
        assert(choices.every(id=>SPECIAL_NIGHTS[id].first<=day));
        const use = {id:'monster_incense',special:choices[1],day};
        g.useVillageItem({...use,day:day+1});
        g.useVillageItem({...use,special:SPECIAL_IDS.find(id=>!choices.includes(id))});
        assert.equal(g.villageItems.backpack().items.monster_incense,2);
        g.useVillageItem(use);
        const loaded=f.open();
        assert.equal(loaded.state.reservedSpecial,choices[1], g.error);
        assert.deepEqual(loaded.state.rng,s.rng); assert.deepEqual(loaded.state.wave,s.wave);
        loaded.useVillageItem(use);
        assert.equal(loaded.villageItems.backpack().items.monster_incense,1);
        const actual = loaded.state;
        while(actual.day < expected) {
            applyCommand(actual,{type:'NIGHT'});
            finishNight(actual,actual.gate);
            applyCommand(actual,{type:'FINALIZE'});
            validateState(actual);
            if(actual.day<expected) {
                assert(!actual.wave.special);
                assert.equal(actual.reservedSpecial,choices[1]);
            }
        }
        assert.equal(actual.wave.special.id,choices[1]);
        assert.equal(actual.reservedSpecial,undefined);
    }
});
