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
const { BAMBOO_AMMO_OFFER } = read('config/ShopConfig');
const { SPLIT_TACTIC, tacticDefinition } = read('config/TacticConfig');
const { ProjectileMotion } = read('view/ProjectileMotion');
const { CombatPresentation } = read('view/CombatPresentation');
const { prepareTestOpening } = read('game/TestTools');

function fixture() {
    const s = createGame(758);
    s.ammoLevels.PIERCE = 1;
    s.towers[0].kind = 'PIERCE';
    s.people.forEach(p => { p.traits = []; });
    applyCommand(s, { type:'NIGHT' });
    const combat = new DailyTaskCombat(), battle = new BattleSimulation(s, combat);
    battle.road = { ...battle.road, pads: [{ x: 360, y: 470 }, ...battle.road.pads.slice(1)] };
    battle.patrol = null;
    battle.cursor = battle.base.wave.entries.length;
    battle.base.towers.slice(1).forEach(t => { t.operator = null; });
    function enemy(x, y, hp = 100) {
        const progress = y - battle.road.progressY(0);
        const {left,right} = battle.road.roadFootprintBounds(y, 'enemy_raider');
        battle.spawn('enemy_raider', progress, 1, (x-(left+right)/2)/(right-left));
        const value = battle.enemies.at(-1);
        Object.assign(value,{hp,maxHp:hp,speed:0});
        return value;
    }
    const shots = () => battle.feedback.filter(e => e.type==='shot');
    return {battle, combat, enemy, shots};
}

test('spring bamboo supply and level save atomically and old schema-6 saves lacking the level load locked', () => {
    const db = new Map(), port = {
        read:key=>db.get(key)??null,write:(key,value)=>db.set(key,value),remove:key=>db.delete(key)
    };
    const s = createGame(182); s.coins = 500; prepareTestOpening(s);
    const store = new SaveStore(port);
    assert.equal(store.inspect().kind,'new');
    store.prepare(s);store.commit();
    const game = new GameSession(new SaveStore(port)); game.load();
    assert.equal(ownsTowerAmmo(game.state,'PIERCE'),false);
    assert.throws(()=>applyCommand(game.state,{type:'TOWER',index:0,kind:'PIERCE'}),/购买春笋弹/);
    game.buyItem(BAMBOO_AMMO_OFFER.id);
    assert.equal(game.state.coins,500-BAMBOO_AMMO_OFFER.coins);
    assert.equal(game.state.ammoLevels.PIERCE,1);
    assert.equal(game.state.ammoSupply.PIERCE,10);
    assert.deepEqual(game.villageItems.backpack().items,{});
    game.buyItem(BAMBOO_AMMO_OFFER.id);
    assert.equal(game.state.coins,500-BAMBOO_AMMO_OFFER.coins);
    assert.match(game.error,/春笋弹还有剩余场次/);
    game.command({type:'TOWER',index:0,kind:'PIERCE'});
    game.command({type:'UPGRADE_AMMO',kind:'PIERCE',level:1});
    const changed = new GameSession(new SaveStore(port)); changed.load();
    assert.equal(changed.state.towers[0].kind,'PIERCE');
    assert.equal(changed.state.ammoLevels.PIERCE,2);
    assert.equal(changed.state.iceAmmoUnlocked,undefined);
});

test('bamboo hits the first three in order, deals diminishing damage, and never hits off-line or outside targets', () => {
    const {battle,combat,enemy,shots}=fixture();
    const first=enemy(360,416),side=enemy(389,397),second=enemy(360,379),third=enemy(360,345),fourth=enemy(360,329);
    battle.step();
    const [event]=shots();
    assert.deepEqual(event.hurt.map(e=>e.seq),[first.seq,second.seq,third.seq]);
    const {damage,interval,range}=towerStats(battle.base,'PIERCE',1);
    assert.deepEqual([damage,interval,range],[17*1.25+2,1.10/.9,245]);
    assert.deepEqual([first.hp,second.hp,third.hp,side.hp,fourth.hp],[77,85,91,100,100]);
    assert.deepEqual(event.shot.bamboo.end,{x:360,y:345});
    assert.equal(combat.pierce,3);
});

test('split still fires at exactly three primary targets and independent spring bamboo shots may overlap', () => {
    const {battle,enemy,shots}=fixture();
    const first=enemy(360,418),second=enemy(360,394),third=enemy(360,371),last=enemy(360,338);
    battle.tactic=tacticDefinition(SPLIT_TACTIC); battle.bellTicks=100;
    battle.step();
    const volley=shots();
    assert.deepEqual(volley.map(e=>e.target),[first.seq,second.seq,third.seq]);
    assert.deepEqual(volley.map(e=>e.hurt.map(enemy=>enemy.seq)),[
        [first.seq,second.seq,third.seq],[second.seq,third.seq,last.seq],[third.seq,last.seq]
    ]);
    assert.deepEqual([first.hp,second.hp,third.hp,last.hp],[77,62,53,76]);
});

test('one pooled bamboo projectile reveals contacts in sequence and handles skipped visual ticks', () => {
    const {battle,enemy,shots}=fixture();
    const first=enemy(360,414), second=enemy(360,381), last=enemy(360,342);
    enemy(390,390);
    battle.step();
    const feedback=new CombatPresentation(), motion=new ProjectileMotion();
    feedback.sync(battle,shots()); motion.update(battle,undefined,battle.road.pads,undefined,feedback);
    assert.equal(motion.poses.length,1);
    assert(!feedback.flashing(first.seq));
    battle.tick+=3; feedback.advance(.15); motion.update(battle,undefined,battle.road.pads,undefined,feedback);
    assert(feedback.flashing(first.seq));
    assert(!feedback.flashing(second.seq));
    battle.tick+=10; feedback.advance(.5); motion.update(battle,undefined,battle.road.pads,undefined,feedback);
    assert(feedback.flashing(second.seq)&&feedback.flashing(last.seq));
    assert.equal(motion.poses.length,1);
    assert.equal(motion.poses[0].bamboo.visible.length,2);
});

test('spring bamboo clips traversal at the ordinary tower range and crosses at most 100 units after the first hit', () => {
    const close = fixture();
    const front=close.enemy(360,415), inside=close.enemy(360,317), beyond=close.enemy(360,310);
    close.battle.step();
    assert.deepEqual(close.shots()[0].hurt.map(e=>e.seq),[front.seq,inside.seq]);
    assert.equal(beyond.hp,100);
    assert.equal(close.shots()[0].shot.bamboo.end.y,315);

    const far=fixture();
    const atStart=far.enemy(360,262), edge=far.enemy(360,225), out=far.enemy(360,224);
    far.battle.step();
    assert.deepEqual(far.shots()[0].hurt.map(e=>e.seq),[atStart.seq,edge.seq]);
    assert.equal(out.hp,100);
    assert.equal(far.shots()[0].shot.bamboo.end.y,225);
});

test('old in-progress nights load without a bamboo migration and replay the existing tower hits', () => {
    const s=createGame(15);
    prepareTestOpening(s);
    applyCommand(s,{type:'NIGHT'});
    const data=new Map(), port={read:key=>data.get(key)??null,write:(key,value)=>data.set(key,value)};
    const store=new SaveStore(port);
    store.inspect();store.prepare(s);store.commit();
    const before=[...data];
    const loaded=new SaveStore(port).inspect();
    assert.equal(loaded.kind,'ready');
    assert.equal(loaded.state.ammoLevels.PIERCE,undefined);
    const a=new BattleSimulation(s), b=new BattleSimulation(loaded.state);
    let count=0;
    for(let i=0;i<240;i++){
        a.step();b.step();
        const shots=a.feedback.filter(e=>e.type==='shot');
        assert.deepEqual(b.feedback.filter(e=>e.type==='shot'),shots);
        count+=shots.length;
    }
    assert(count>0);
    assert.deepEqual([...data],before);
});
