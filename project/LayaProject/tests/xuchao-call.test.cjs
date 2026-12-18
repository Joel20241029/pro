const { test } = require('node:test');
const assert = require('node:assert/strict');
const read = name => require(process.env.DAIDAI_TEST_BUILD + '/' + name + '.js');
const { GameSession } = read('game/GameSession');
const { SaveStore } = read('storage/SaveStore');
const { prepareTestOpening, setTestWave, grantTestHero } = read('game/TestTools');
const { validateState } = read('storage/StateValidation');
const { VILLAGE_ITEM_KEYS } = read('storage/VillageItemStorage');
const { HERO_CARD_ROSTER } = read('config/HeroCardConfig');
const { RULE } = read('config/RuleConfig');
const { XUCHAO_CALL: item } = read('config/ShopConfig');
const { reserveHeroes } = read('game/HeroTeam');
const ids = HERO_CARD_ROSTER.map(h => h.actorId);
const carry = { type:'NIGHT', battleItem:item.id };
const stock = g => g.villageItems.backpack().items[item.id] ?? 0;

function village(team, reserves, day = 49) {
    const disk = new Map(), fault = {};
    const port = {read:k=>disk.get(k) ?? null, remove:k=>disk.delete(k), write(k,v) {
        disk.set(k,v);
        if (fault.after === k) throw Error('interrupted');
    }};
    const open = () => { const g = new GameSession(new SaveStore(port), () => '2026-12-17'); g.load(); return g; };
    const g = open();
    g.newVillage();
    prepareTestOpening(g.state, [...team, ...reserves][0]);
    setTestWave(g.state, day);
    for (const id of [...team, ...reserves]) grantTestHero(g.state, id);
    g.state.selectedHeroes = team;
    g.state.legacy.lastRationDate = '2026-12-17';
    g.state.coins = 400;
    g.buyItem(item.id);
    return {g, open, fault};
}
function advance(b, to) {
    while (b.tick < to && !b.outcome) b.step();
    assert.equal(b.tick, to, b.outcome);
}

test('36胜开放；英雄不足提示不扣件；免费空投不会召唤', () => {
    const {g,open} = village(ids.slice(0,3), [], 36);
    assert.match(g.error, /36/);
    setTestWave(g.state, 37);
    g.buyItem(item.id);
    assert.equal(g.state.coins,340);
    g.command(carry);
    const b = g.battle;
    assert.equal(g.useBattleItem(b),false);
    assert.match(g.error,/英雄不足/);
    assert.equal(b.battleItemUsed,false);
    advance(b,b.airdrop.freeAt+1);
    assert.ok(b.airdrop.supply);
    assert.equal(b.heroDrop,undefined);
    b.outcome = 'WIN';
    g.finishBattle(b,structuredClone(g.state));
    assert.equal(stock(open()),1);
});
test('无人上阵可支援，不额外发免费箱，自动开箱才开始计时',()=>{
    const {g} = village([], [ids[0]]);
    g.command(carry);
    const b = g.battle;
    assert.ok(b,g.error);
    assert.equal(b.airdrop,undefined);
    assert.ok(g.useBattleItem(b));
    const d = b.heroDrop;
    assert.ok(!g.useBattleItem(b) && !g.openHeroChest());
    advance(b,d.autoOpen-1);
    assert.equal(d.landed,undefined);
    assert.deepEqual(b.deployedHeroes,[]);
    b.step();
    assert.equal(d.landed,d.autoOpen);
    assert.deepEqual(b.deployedHeroes,[ids[0]]);
    assert.equal((d.until-d.landed)*RULE.step/b.normalPace,60);
    assert.ok(!g.openHeroChest());
});
test('空降与免费箱独立，暂停和重开、读档、篡改候补', () => {
    const {g,open}=village(ids.slice(0,3),ids.slice(3));
    assert.equal(reserveHeroes(g.state).length,ids.length-3);
    g.command(carry);
    const b=g.battle, id=g.state.night.battleItem.reinforcement;
    assert.ok(ids.slice(3).includes(id));
    const invalid=structuredClone(g.state);
    invalid.night.battleItem.reinforcement=ids[0];
    assert.throws(()=>validateState(invalid), /道具/);
    advance(b,b.airdrop.freeAt);
    const supply=b.airdrop.supply;
    assert.ok(g.useBattleItem(b));
    advance(b,b.heroDrop.release+1);
    assert.ok(g.canCollectAirdrop && g.canOpenHeroChest);
    g.pause('USER');
    assert.ok(!g.openHeroChest());
    g.resume('USER');
    assert.ok(g.openHeroChest());
    assert.equal(b.airdrop.supply,supply);
    assert.ok(g.canCollectAirdrop);
    assert.equal(b.heroDrop.landed,b.tick);
    assert.ok(!g.openHeroChest());
    g.pause('CHOICE'); g.abandonNight('RESTART'); g.resume('CHOICE');
    assert.ok(!g.battle.heroDrop && g.useBattleItem(g.battle));
    assert.equal(g.battle.heroDrop.id,id);
    const loaded=open();
    assert.ok(!loaded.battle.heroDrop && loaded.useBattleItem(loaded.battle));
    assert.equal(loaded.battle.heroDrop.id,id);
    assert.equal(stock(loaded),1);
});
for (const id of ids) test('空降第四席参战整60秒，离场后继续守村 '+id, () => {
    const team = ids.filter(h=>h!==id).slice(0,3);
    const {g}=village(team,[id]);
    g.command(carry);
    const b=g.battle;
    assert.ok(b,g.error);
    b.testGateInvulnerable=true;
    assert.ok(g.useBattleItem(b));
    const d=b.heroDrop;
    assert.equal(d.id,id);
    advance(b,d.release);
    assert.ok(!b.heroReady(id));
    assert.ok(g.openHeroChest());
    assert.deepEqual(b.base.night.activeHeroes,team);
    assert.equal(d.until-d.landed,Math.round(60*b.normalPace/RULE.step));
    assert.deepEqual(b.scheduler.activeFoot(id), d.at);
    for(let n=0;n<60;n++) {
        advance(b,d.landed+Math.round(n*b.normalPace/RULE.step));
        const foot=b.scheduler.activeFoot(id);
        assert.ok(Number.isFinite(foot?.x+foot?.y));
    }
    advance(b,d.until-1);
    assert.ok(b.heroReady(id));
    b.step();
    assert.ok(!b.heroReady(id));
    assert.deepEqual(b.deployedHeroes,team);
    assert.ok(!b.enemies.some(e=>e.maguochengHeld));
    advance(b,d.until+100);
    validateState(g.state);
});
test('成功呼叫即使用，胜败和保存重试只扣一次',()=>{
    for (const outcome of ['WIN','LOSE']) {
        const {g,open,fault}=village([ids[0]],[ids[1]]);
        g.command(carry);
        const b=g.battle;
        assert.ok(g.useBattleItem(b));
        b.outcome=outcome;
        if(outcome==='LOSE') b.gate=0;
        fault.after=VILLAGE_ITEM_KEYS.backpack;
        g.finishBattle(b,structuredClone(g.state));
        assert.ok(g.saves.pending);
        delete fault.after; g.retry();
        assert.equal(stock(open()),0);
    }
});
test('二姐作为援军，已开战存档沿用原拳法',()=>{
    const {g, open}=village([],['Hero:erjie']);
    g.command(carry);
    assert.ok(g.battle,g.error);
    assert.equal(open().battle.reserve.actor.groupLift,true);
    const old=structuredClone(g.state);
    delete old.night.erjieCombat;
    validateState(old);
    const {BattleSimulation}=read('game/BattleSimulation');
    assert.equal(new BattleSimulation(old).reserve.actor.groupLift,false);
});

test('马国成、曹大壮作为援军时按开战版本恢复距离', () => {
    const { BattleSimulation } = read('game/BattleSimulation');
    for (const [name, windup, hit, oldWindup, oldHit] of [['maguocheng', 40, 52, 46, 64], ['caodazhuang', 175, 175, 205, 205]]) {
        const { g, open } = village([], ['Hero:' + name]);
        g.command(carry);
        assert.ok(g.battle, g.error);
        assert.deepEqual(open().battle.reserve.actor.fieldReach, { windup, hit });
        const old = structuredClone(g.state);
        delete old.night[name + 'Combat'];
        validateState(old);
        assert.deepEqual(new BattleSimulation(old).reserve.actor.fieldReach, { windup: oldWindup, hit: oldHit });
    }
});
