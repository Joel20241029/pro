const { createLegacyHeroVillage } = require('./helpers/legacy-hero-village.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const read = name => require(path.join(process.env.DAIDAI_TEST_BUILD, name));
const { ERBAI } = read('config/ErbaiHeroConfig');
const { RULE } = read('config/RuleConfig');
const { ErbaiSortie, erbaiDamage, erbaiCombatDamage } = read('game/ErbaiSortie');
const { shoulderRoad } = read('game/BattleRoad');
const { applyCommand } = read('game/VillageRules');
const { generateWave } = read('game/WaveGenerator');
const { BattleSimulation } = read('game/BattleSimulation');
const { DailyTaskCombat } = read('game/DailyTaskCombat');
const targetHealth = 10_000_000;

function swingSimulation(steps, count = 5) {
    const hero = new ErbaiSortie(18, shoulderRoad, undefined, 100);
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

test('normal swings hit one enemy below three valid targets and at most two in crowds, at full damage', () => {
    for (const count of [1,2,3,5,10]) {
        const {hero,attacks,swings}=swingSimulation(650,count);
        assert.equal(hero.intervalTicks, ERBAI.intervalSeconds / RULE.step);
        assert.equal(new Set(attacks.map(hit=>hit.tick)).size,attacks.length);
        assert(Math.abs(attacks.length - 650/hero.intervalTicks)<2);
        assert(attacks.every(hit=>hit.hurt.length === (count >= 3 ? 2 : 1)));
        assert(attacks[0].hurt.every(e=>e.hp === targetHealth - 18));
        assert.deepEqual(swings.map(swing=>swing.tick), attacks.map(hit=>hit.tick));
        assert(swings.every((swing,i)=>swing.sequence===i+1));
    }
});

test('crowd threshold excludes dead, distant and rear targets at contact', () => {
    const {hero,targets}=swingSimulation(1);
    targets[2].enemy.hp = 0;
    targets[3].at.y = 350;
    targets[4].at.y = 650;
    const hits=[];
    for (let tick=2;tick<=12;tick++) {
        const hit=hero.advance(tick,targets);
        if(hit) hits.push(hit);
    }
    assert.equal(hits.length,1);
    assert.equal(hits[0].hurt.length,1);
    assert(hits[0].hurt[0].seq < 2);
});

test('an empty Erbai swing emits one presentation cue on its contact step', () => {
    const hero=new ErbaiSortie(18,shoulderRoad,undefined,100);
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
    applyCommand(s,{type:'RECRUIT_ERBAI'});
    assert.equal(s.coins,0);
    assert.throws(()=>applyCommand(s,{type:'RECRUIT_ERBAI'}), /已加入/);
    applyCommand(s,{type:'SET_HERO_TEAM', ids:['Hero:zhizhuo', ERBAI.actorId]});
    applyCommand(s,{type:'NIGHT'});
    const sim=new BattleSimulation(s), replay=new BattleSimulation(JSON.parse(JSON.stringify(s)));
    assert(sim.erbai && !sim.erbai.ready);
    assert.equal(sim.erbai.damage,erbaiCombatDamage(erbaiDamage(s.day,s.wave.rhythm),s.night.erbaiCombat));
    assert.equal(replay.erbai.damage,sim.erbai.damage);
    for(let i=0;i<90;i++){sim.step();replay.step();}
    assert(sim.erbai.ready);
    assert.deepEqual(sim.erbai.position,replay.erbai.position);
    assert.deepEqual(sim.enemies,replay.enemies);
    const tasks=new DailyTaskCombat();
    tasks.observe([{type:'erbaiHit',hurt:[{kind:'enemy_raider',hp:-1}]}]);
    assert.equal(tasks.totalKills,1);
});
