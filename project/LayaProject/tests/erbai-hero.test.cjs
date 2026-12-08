const { createLegacyHeroVillage } = require('./helpers/legacy-hero-village.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const read = name => require(path.join(process.env.DAIDAI_TEST_BUILD, name));
const { ERBAI } = read('config/ErbaiHeroConfig');
const { RULE } = read('config/RuleConfig');
const { ErbaiSortie, erbaiAudience, erbaiDamage } = read('game/ErbaiSortie');
const { shoulderRoad } = read('game/BattleRoad');
const { applyCommand } = read('game/VillageRules');
const { generateWave } = read('game/WaveGenerator');
const { BattleSimulation } = read('game/BattleSimulation');
const { DailyTaskCombat } = read('game/DailyTaskCombat');
const targetHealth = 10_000_000;

const people = (female, male) =>
    Array.from({length: female + male}, (_, i) => ({sex:i < female ? 'FEMALE' : 'MALE', adult:i % 2 === 0, nights:i % 3}));

function swingSimulation(female, male, steps, count = 5) {
    const hero = new ErbaiSortie(18, people(female, male), shoulderRoad, undefined, 100);
    Object.assign(hero.position, {x:360,y:600});
    const targets = Array.from({length:count}, (_, i) => ({
        enemy:{seq:i,hp:targetHealth,kind:'enemy_raider'}, at:{x:354+i*3,y:571-i}
    }));
    const attacks = [], swings = [];
    for (let tick=1; tick<=steps; tick++) {
        const hit = hero.advance(tick, targets);
        if (hit) attacks.push(hit);
        swings.push(...hero.swingCues);
    }
    return {hero,targets,attacks,swings};
}

test('counts the complete roster, keeps parity neutral, and reports the direction even for a net difference of one', () => {
    assert.deepEqual(erbaiAudience(people(8,5)),{difference:3,multiplier:3,targets:3});
    assert.deepEqual(erbaiAudience(people(5,5)),{difference:0,multiplier:1,targets:1});
    assert.deepEqual(erbaiAudience(people(5,8)),{difference:-3,multiplier:1/3,targets:1});
    assert.deepEqual(erbaiAudience(people(3,2)),{difference:1,multiplier:1,targets:1});
    assert.deepEqual(erbaiAudience(people(2,3)),{difference:-1,multiplier:1,targets:1});
});

test('swings hit only living targets in reach, multiply each target damage and preserve the opposite single-target divisor', () => {
    const positive=swingSimulation(8,5,850), neutral=swingSimulation(5,5,850), negative=swingSimulation(5,8,850);
    assert(positive.attacks.length > neutral.attacks.length*2.8);
    assert(negative.attacks.length < neutral.attacks.length/2);
    assert(positive.attacks.every(hit=>hit.hurt.length===3));
    assert(neutral.attacks.every(hit=>hit.hurt.length===1));
    assert(negative.attacks.every(hit=>hit.hurt.length===1));
    assert.equal(positive.attacks[0].hurt[0].hp, targetHealth-18*3);
    assert.equal(negative.attacks[0].hurt[0].hp, targetHealth-18/3);
    assert.equal(swingSimulation(6,7,1).hero.intervalTicks,ERBAI.intervalSeconds/RULE.step);
    assert.equal(swingSimulation(8,5,20,2).attacks[0].hurt.length,2);
});

test('highest feasible imbalance preserves sub-step cadence without dropping contact events', () => {
    const {hero,attacks,swings}=swingSimulation(RULE.populationCap,0,650);
    assert(hero.intervalTicks > 1 && hero.intervalTicks < 2);
    assert.equal(new Set(attacks.map(hit=>hit.tick)).size,attacks.length);
    assert(Math.abs(attacks.length - 650/hero.intervalTicks)<2);
    assert.equal(attacks[0].hurt[0].hp,targetHealth-18*RULE.populationCap);
    assert.deepEqual(swings.map(swing=>swing.tick), attacks.map(hit=>hit.tick));
    assert(swings.every((swing,i)=>swing.sequence===i+1));
});

test('an empty Erbai swing emits one presentation cue on its contact step', () => {
    const hero=new ErbaiSortie(18,people(4,4),shoulderRoad,undefined,100);
    Object.assign(hero.position,{x:360,y:600});
    const target={enemy:{seq:1,hp:100,kind:'enemy_raider'},at:{x:360,y:580}};
    assert.equal(hero.advance(1,[target]),null);
    assert.equal(hero.motion,'attack');
    const swings=[];
    for(let tick=2;tick<=12;tick++) {
        assert.equal(hero.advance(tick,[]),null);
        swings.push(...hero.swingCues);
    }
    assert.deepEqual(swings,[{type:'erbaiSwing',at:{x:360,y:600},tick:5,sequence:1}]);
    assert.equal(target.enemy.hp,100);
});

test('recruitment, team selection and replay share persisted roster and normal kill accounting', () => {
    const s=createLegacyHeroVillage(14);
    assert.throws(()=>applyCommand(s,{type:'RECRUIT_ERBAI'}), /24/);
    s.day=ERBAI.recruitment.waves+1;
    s.completed=s.legacy.bestNight=s.day-1;
    s.wave=generateWave(s);
    s.coins=ERBAI.recruitment.coins;
    s.people[0].sex='FEMALE';
    applyCommand(s,{type:'RECRUIT_ERBAI'});
    assert.equal(s.coins,0);
    assert.throws(()=>applyCommand(s,{type:'RECRUIT_ERBAI'}), /已加入/);
    applyCommand(s,{type:'SET_HERO_TEAM', ids:['Hero:zhizhuo', ERBAI.actorId]});
    applyCommand(s,{type:'NIGHT'});
    const sim=new BattleSimulation(s), replay=new BattleSimulation(JSON.parse(JSON.stringify(s)));
    assert(sim.erbai && !sim.erbai.ready);
    assert.equal(sim.erbai.damage,erbaiDamage(s.day,s.wave.rhythm)*erbaiAudience(s.people).multiplier);
    assert.deepEqual(replay.erbai.audience,sim.erbai.audience);
    for(let i=0;i<90;i++){sim.step();replay.step();}
    assert(sim.erbai.ready);
    assert.deepEqual(sim.erbai.position,replay.erbai.position);
    assert.deepEqual(sim.enemies,replay.enemies);
    const tasks=new DailyTaskCombat();
    tasks.observe([{type:'erbaiHit',hurt:[{kind:'enemy_raider',hp:-1}]}]);
    assert.equal(tasks.totalKills,1);
});
