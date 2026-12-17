const assert = require('node:assert/strict');
const { test } = require('node:test');
const read = name => require(`${process.env.DAIDAI_TEST_BUILD}/${name}.js`);
const { DAILY_TASKS, DENSE_TASK_GOALS, TASK_GOALS, featureUnlocked } = read('config/DailyTaskConfig');
const { createGame, applyCommand } = read('game/VillageRules');
const { clone } = read('game/GameState');
const { generateWave } = read('game/WaveGenerator');
const { BattleSimulation } = read('game/BattleSimulation');
const { DailyTaskCombat } = read('game/DailyTaskCombat');
const { prepareDailyTasks, creditTaskCommand, creditTaskVictory } = read('game/DailyTasks');
const { claimDailyTask, dailyTaskStatus, dailyTasksClaimable, validDailyTaskDay } = read('game/DailyTaskState');
const { SaveStore } = read('storage/SaveStore');
const { GameSession } = read('game/GameSession');
const { gateCapacity } = read('game/Growth');
const { HERO_CARDS, HERO_CARD_ROSTER } = read('config/HeroCardConfig');
const { grantTestHeroes, prepareTestOpening, setTestWave } = read('game/TestTools');

const today = '2026-11-18', tomorrow = '2026-11-19';
function village(seed = 42) {
    const s = createGame(seed);
    s.completed = s.legacy.bestNight = 6;
    s.day = 7; s.wave = generateWave(s);
    return s;
}
function attach(s, options) {
    s.dailyTasks = { date: today, tasks: options.map(task => ({ goal: 1, progress: 0,
        reward: 'village_horn', claimed: false, ...task })) };
    return s;
}
function savedSession(s) {
    let date = today;
    const slots = new Map(), port = { read: key => slots.get(key) ?? null, write: (key,value) => slots.set(key,value) };
    const store = new SaveStore(port);
    store.inspect(); store.prepare(s); store.commit();
    const open = () => { const game = new GameSession(new SaveStore(port), () => date); game.load(); return game; };
    return { open, port, next: () => date = tomorrow };
}
function advanceToTaskDate(game, date) {
    for (let frame = 0; frame < 1500 && game.state.dailyTasks?.date !== date; frame++) game.update(.05);
    assert.equal(game.state.dailyTasks?.date, date);
}
test('three entrances open at 1, 0 and 6; existing scores qualify on loaded saves', () => {
    assert.equal(Object.keys(TASK_GOALS).length, 19);
    for (const [feature, threshold] of [['ranking',1],['tactics',0],['dailyTasks',6]]) {
        assert(!featureUnlocked(threshold-1,feature));
        assert(featureUnlocked(threshold,feature));
    }
    const s = createGame(1);
    s.legacy.bestNight = 5;
    prepareDailyTasks(s,today);
    assert.equal(s.dailyTasks,undefined);
    s.legacy.bestNight = 6;
    prepareDailyTasks(s,today);
    assert(validDailyTaskDay(s.dailyTasks));
});
test('generated tasks remain unchanged on same date, carry one small reward each and leave actual village RNG, towers and wave intact', () => {
    const seen = new Set(), pools = [new Set(), new Set()];
    for (let seed=1;seed<=35;seed++) {
        const s = village(seed);
        s.coins = 150; s.gate -= 20;
        // 生成覆盖需要可完成的战斗任务，给翻倍后的来敌安排足够火力。
        s.towers[0].level = 8; s.towers[1].level = 8;
        const baseline = clone(s);
        prepareDailyTasks(s,today);
        assert.equal(s.dailyTasks.tasks.length, DAILY_TASKS.limit);
        assert(validDailyTaskDay(s.dailyTasks));
        const rewards = s.dailyTasks.tasks.map(task => task.reward);
        assert.equal(new Set(rewards).size, 3);
        assert(rewards.slice(0, 2).every(id => DAILY_TASKS.pool.includes(id)));
        pools.forEach((pool, slot) => pool.add(rewards[slot]));
        assert.equal(rewards[2], 'liang_essence');
        s.dailyTasks.tasks.forEach(t=>{
            assert(!['farmer', 'loggers', 'rations'].includes(t.kind));
            seen.add(t.kind);
            if (t.kind === 'kills' || t.kind === 'enemyKind') {
                const [min,max] = DENSE_TASK_GOALS[t.kind];
                assert(t.goal >= min && t.goal <= max);
            }
        });
        const { dailyTasks, ...v } = s;
        assert.deepEqual(v,baseline);
        s.coins=0; prepareDailyTasks(s,today);
        assert.equal(s.dailyTasks,dailyTasks);
        prepareDailyTasks(s,'2026-11-17');
        assert.equal(s.dailyTasks,dailyTasks);
    }
    for (const pool of pools) assert.deepEqual(pool, new Set(DAILY_TASKS.pool));
    assert(seen.size >= 12, [...seen].join(','));
});
test('full repair charges once at the single-repair price including the last partial repair', () => {
    for (const durability of [1, 79, 80, 81, 159, 160, 199]) {
        const s = attach(village(), [{kind:'repair'}]); s.gate = durability; s.coins = 100;
        const singles = clone(s), before = clone(s);
        while (singles.gate < gateCapacity(singles)) applyCommand(singles,{type:'REPAIR'});
        const command = {type:'REPAIR',full:true};
        applyCommand(s,command); creditTaskCommand(before,s,command,today);
        assert.equal(s.gate, singles.gate); assert.equal(s.coins, singles.coins);
        assert.equal(s.dailyTasks.tasks[0].progress, 1);
        assert.throws(() => applyCommand(s,command));
    }
    const s = village(); s.gate = 80; s.coins = 20;
    assert.throws(() => applyCommand(s,{type:'REPAIR',full:true}));
    assert.deepEqual([s.gate,s.coins],[80,20]);
    applyCommand(s,{type:'REPAIR'}); assert.deepEqual([s.gate,s.coins],[120,13]);
});
test('old combat task goals still load alongside the dense-wave ranges', () => {
    const s = attach(village(), [{ kind: 'kills', goal: 12 }, { kind: 'enemyKind', goal: 4, enemy: 'enemy_raider' }]);
    assert(validDailyTaskDay(s.dailyTasks));
    const loaded = savedSession(s).open();
    assert.deepEqual(loaded.state.dailyTasks, s.dailyTasks);
    s.dailyTasks.tasks[0].goal = 18;
    s.dailyTasks.tasks[1].goal = 6;
    assert(validDailyTaskDay(s.dailyTasks));
    s.dailyTasks.tasks[0].goal = 13;
    assert(!validDailyTaskDay(s.dailyTasks));
});
test('generation rejects won-night and tower goals in a doomed next wave and rejects blocked construction', () => {
    for(let seed=1;seed<=10;seed++) {
        const s=village(seed);
        s.coins=0; s.houses=100; s.gate=1;
        s.towers=s.towers.map(() => ({kind:null,level:0}));
        prepareDailyTasks(s,today);
        assert.deepEqual(s.dailyTasks.tasks, []);
        assert(validDailyTaskDay(s.dailyTasks));
    }
});
test('battle tasks stay available when arrivals extend past the old forecast window', () => {
    const s = village();
    s.day = 24;
    s.completed = s.legacy.bestNight = 23;
    s.wave = generateWave(s);
    s.gateLevel = 12;
    s.gate = gateCapacity(s);
    for (const tower of s.towers) if (tower.kind) tower.level = 20;
    assert(s.wave.entries.at(-1).tick > 3600);
    prepareDailyTasks(s, today);
    assert(['win', 'kills', 'gateHealth', 'gateHits', 'enemyKind', 'enemyTypes'].includes(s.dailyTasks.tasks[0]?.kind));
});
test('construction and expansion progress advance only for real successful changes', () => {
    const s=attach(village(), [{kind:'towerBuild'},{kind:'repair'},{kind:'houseBuild'}]);
    s.coins=200; s.gate=gateCapacity(s)-12;
    const command=c=>{
        const before=clone(s); applyCommand(s,c); creditTaskCommand(before,s,c,today);
        return s.dailyTasks.tasks.map(t=>t.progress);
    };
    assert.deepEqual(command({type:'TOWER',index:0,kind:'STONE'}),[0,0,0]);
    assert.deepEqual(command({type:'TOWER',index:2,kind:'ARROW'}),[1,0,0]);
    assert.deepEqual(command({type:'REPAIR'}),[1,1,0]);
    assert.deepEqual(command({type:'BUILD', kind:'HOUSE'}), [1,1,1]);
});
test('expanding a residence beyond its original limit credits its single daily task', () => {
    const s = attach(village(), [{kind:'houseBuild'}]);
    s.houses = 150; s.coins = 20000;
    const before = clone(s), command = {type:'BUILD', kind:'HOUSE'};
    applyCommand(s, command); creditTaskCommand(before, s, command, today);
    assert.equal(s.houses, before.houses + 1);
    assert.equal(s.dailyTasks.tasks[0].progress, 1);
});
test('removed jobs and individual actions cannot be rolled or accepted as tasks', () => {
    for (const kind of ['sewCoins', 'marriage', 'child', 'operator', 'factoryUpgrade']) {
        assert(!Object.hasOwn(TASK_GOALS, kind));
        assert(!validDailyTaskDay(attach(village(), [{kind}]).dailyTasks));
    }
});
test('successful combat counts actual kills, useful tower hits and successful tactic uses; no credit for defeat', () => {
    const s=attach(village(),[{kind:'kills',goal:6},{kind:'towersHit',goal:2},{kind:'casts'}]);
    prepareTestOpening(s);
    s.towers[0].level=8; s.towers[1].level=8;
    applyCommand(s,{type:'NIGHT'});
    const combat = new DailyTaskCombat(), battle = new BattleSimulation(s,combat);
    assert(battle.bell());
    assert.equal(battle.bell(),false);
    for(let i=0;i<3600&&!battle.outcome;i++) battle.step();
    assert.equal(battle.outcome,'WIN');
    creditTaskVictory(s,tomorrow,battle,combat);
    assert(s.dailyTasks.tasks.every(t=>t.progress===0));
    creditTaskVictory(s,today,battle,combat);
    assert.deepEqual(s.dailyTasks.tasks.map(t=>t.progress),[6,2,1]);
    const lost=attach(village(),[{kind:'kills',goal:6}]);
    creditTaskVictory(lost,today,{outcome:'LOSE'},combat);
    assert.equal(lost.dailyTasks.tasks[0].progress,0);
});
test('claim provides the configured item once and never modifies the wallet', () => {
    const s = attach(village(), [{ kind: 'win', progress: 1 }]);
    const task = s.dailyTasks.tasks[0], wallet = s.coins;
    assert(dailyTasksClaimable(s, today));
    assert.equal(claimDailyTask(s, 'win', today, today), 'village_horn');
    assert.equal(s.coins, wallet);
    assert.equal(dailyTaskStatus(task), 'claimed');
    assert(!dailyTasksClaimable(s, today));
    assert.throws(() => claimDailyTask(s, 'win', today, today), /已经领取/);
});

test('每日三件奖励入背包，重登不能重领，精华可给在世英雄延寿', () => {
    const { LIANG_ESSENCE } = read('config/ShopConfig');
    const state = village();
    prepareTestOpening(state);
    const actor = state.selectedHeroes[0], years = state.heroCards.living[actor].years;
    assert.deepEqual(DAILY_TASKS.pool, ['village_horn', 'monster_incense', 'favor_envelope', 'handa_night']);
    const rewards = ['village_horn', 'favor_envelope', DAILY_TASKS.last];
    attach(state, ['win', 'repair', 'houseBuild'].map((kind, index) =>
        ({ kind, progress: 1, reward: rewards[index] })));
    const f = savedSession(state), game = f.open();
    for (const task of state.dailyTasks.tasks) game.claimTask(task.kind, today);
    const current = f.open();
    assert.deepEqual(current.villageItems.backpack().items, { village_horn: 1, favor_envelope: 1, liang_essence: 1 });
    assert.deepEqual(current.state.heroCards, state.heroCards);
    assert.equal(current.state.coins, state.coins);
    current.claimTask('houseBuild', today);
    assert.match(current.error, /已经领取/);
    current.useEssence(actor);
    const after = f.open(), added = after.state.heroCards.living[actor].years - years;
    assert(added >= LIANG_ESSENCE.minNights && added <= LIANG_ESSENCE.maxNights);
    assert.equal(after.state.coins, state.coins);
    assert.deepEqual(after.villageItems.backpack().items, { village_horn: 1, favor_envelope: 1 });
});

test('五种任务消耗品在写入中断后重试及读档都只发一件', () => {
    for (const reward of [...DAILY_TASKS.pool, DAILY_TASKS.last]) {
        const s = attach(village(), [{ kind: 'win', progress: 1, reward }]);
        const f = savedSession(s), game = f.open(), write = f.port.write;
        f.port.write = (key, value) => { write(key, value); throw Error('interrupted after write'); };
        game.claimTask('win', today);
        assert(game.saves.pending);
        game.claimTask('win', today);
        f.port.write = write;
        game.retry();
        assert(!game.saves.pending, game.error);
        const restored = f.open();
        assert.equal(restored.state.dailyTasks.tasks[0].claimed, true);
        assert.deepEqual(restored.villageItems.backpack().items, { [reward]: 1 });
    }
});

test('a failed claim retries the exact save candidate even at midnight; no old reward can be claimed on the new day', () => {
    const s=attach(village(),[{kind:'win',progress:1}]); s.coins=50;
    const f=savedSession(s), game=f.open(), write=f.port.write;
    f.port.write=()=>{ throw Error('write failed'); };
    game.claimTask('win',today);
    assert(game.saves.pending);
    assert.equal(game.state.coins,50);
    assert.equal(game.saves.pending.state.coins,50);
    assert(game.saves.pending.state.dailyTasks.tasks[0].claimed);
    game.claimTask('win',today);
    assert.equal(game.saves.pending.state.coins,50);
    f.next(); f.port.write=write; game.retry();
    assert.equal(game.state.coins,50); assert.equal(game.villageItems.backpack().items.village_horn,1);
    assert(game.state.dailyTasks.tasks[0].claimed);
    advanceToTaskDate(game, tomorrow);
    const reopened=f.open(); reopened.claimTask('win',today);
    assert.equal(reopened.state.coins,50); assert.equal(reopened.villageItems.backpack().items.village_horn,1);
    assert.match(reopened.error,/已刷新/);
});
test('midnight refreshes an existing village; a restart clears all tasks until that village unlocks them', () => {
    const s=attach(village(),[{kind:'win',progress:1,claimed:true},{kind:'repair',progress:1}]);
    const f=savedSession(s), game=f.open();
    assert.deepEqual(game.state.dailyTasks,s.dailyTasks);
    game.pause('CHOICE'); f.next(); advanceToTaskDate(game, tomorrow);
    assert(game.state.dailyTasks.tasks.every(t=>!t.claimed&&t.progress===0));
    assert.equal(f.open().state.dailyTasks.date,tomorrow);
    game.newVillage();
    assert.equal(game.state.legacy.bestNight, 0);
    assert.equal(game.state.dailyTasks, undefined);
    assert.equal(f.open().state.dailyTasks, undefined);
});
test('legacy saves may omit daily data; malformed rewards, dates and duplicate tasks fail validation', () => {
    const old=savedSession(village());
    advanceToTaskDate(old.open(), today);
    const s=attach(village(),[{kind:'win',progress:1}]);
    for(const corrupt of [
        d=>d.date='2026-02-30', d=>d.tasks[0].reward=9, d=>d.tasks.push(d.tasks[0]), d=>d.tasks[0].progress=2,
        d=>d.tasks[0].reward='unknown', d=>d.tasks[0].kind='toString', d=>{d.tasks[0].kind='equipped'; d.tasks[0].tactic='unknown';}
    ]) {
        const record=clone(s.dailyTasks); corrupt(record); assert(!validDailyTaskDay(record));
    }
});

test('starting a night finishes only the remaining forecast steps and preserves the complete snapshot', () => {
    const s = village();
    const f = savedSession(s), game = f.open(), expected = clone(game.state);
    const step = BattleSimulation.prototype.step;
    let steps = 0;
    BattleSimulation.prototype.step = function (...args) { steps++; return step.apply(this, args); };
    try {
        prepareDailyTasks(expected, today);
        const total = steps;
        applyCommand(expected, { type: 'NIGHT' });
        steps = 0;
        game.update(.05);
        assert(steps > 0 && steps < total);
        game.command({ type: 'NIGHT' });
        assert.equal(game.error, '');
        assert.equal(steps, total);
        assert.deepEqual(game.state, expected);
        assert.deepEqual(f.open().state, expected);
    } finally {
        BattleSimulation.prototype.step = step;
    }
});

test('rejected actions do not lose the pending daily tasks or credit the rejected action', () => {
    const f = savedSession(village()), game = f.open(), expected = clone(game.state);
    prepareDailyTasks(expected, today);
    game.update(.05);
    game.command({ type: 'UPGRADE', index: -1 });
    assert.match(game.error, /尚未建塔/);
    assert.equal(game.state.dailyTasks, undefined);
    advanceToTaskDate(game, today);
    assert.deepEqual(f.open().state.dailyTasks, expected.dailyTasks);
});

test('a command after midnight discards an in-flight forecast from the previous date', () => {
    const f = savedSession(village()), game = f.open(), expected = clone(game.state);
    game.update(.05);
    f.next();
    prepareDailyTasks(expected, tomorrow);
    game.command({ type: 'NIGHT' });
    assert.equal(game.error, '');
    assert.deepEqual(game.state.dailyTasks, expected.dailyTasks);
});

test('a long win recap saves and reloads before any new-date task forecast runs', () => {
    const state = createGame(42);
    prepareTestOpening(state);
    setTestWave(state, 60);
    grantTestHeroes(state);
    for (const { actorId } of HERO_CARD_ROSTER) {
        const hero = state.heroCards.living[actorId];
        hero.years = 1;
        hero.lived = HERO_CARDS.startingYears - 1;
    }
    attach(state, [{ kind: 'win' }]);
    applyCommand(state, { type: 'NIGHT' });
    const f = savedSession(state), game = f.open(), battle = game.battle;
    const pad = battle.road.pads.find((_, index) => battle.base.towers[index].kind);
    let progress = 0, closest = Infinity;
    for (let i = 0; i < battle.road.length; i++) {
        const point = battle.road.pointAt(i), distance = Math.hypot(point.x - pad.x, point.y - pad.y);
        if (distance < closest) { closest = distance; progress = i; }
    }
    battle.cursor = battle.base.wave.entries.length;
    battle.enemies = [{ seq: 1, kind: 'enemy_raider', hp: 1, appearanceSeed: 0, progress, road: battle.road,
        walkDistance: 0, speed: 0, slow: 0, slowTicks: 0, born: 0, summoned: 0 }];
    f.next();
    let forecastSteps = 0;
    const step = BattleSimulation.prototype.step;
    BattleSimulation.prototype.step = function (...args) {
        if (this !== battle) forecastSteps++;
        return step.apply(this, args);
    };
    try {
        game.update(.05);
        assert.equal(battle.outcome, 'WIN');
        assert.equal(game.state.completed, 60);
        assert.equal(game.state.phase, 'DAY');
        assert.match(game.state.summary, /寿终/);
        assert(game.state.summary.length >= 300);
        assert.equal(f.open().state.summary, game.state.summary);
        game.dismissLabor(game.state.completed);
        assert.equal(game.state.phase, 'DAY');
        assert.equal(game.state.dailyTasks.date, today);
        assert.equal(forecastSteps, 0);
        const expected = clone(game.state);
        prepareDailyTasks(expected, tomorrow);
        forecastSteps = 0;
        game.update(.05);
        assert(forecastSteps > 0 && forecastSteps <= 96);
        assert.equal(game.state.dailyTasks.date, today);
        advanceToTaskDate(game, tomorrow);
        assert.deepEqual(game.state.dailyTasks, expected.dailyTasks);
        assert.deepEqual(f.open().state.dailyTasks, expected.dailyTasks);
    } finally {
        BattleSimulation.prototype.step = step;
    }
});

test('当前任务与战前回村快照使用相同奖励，已领库存不变', () => {
    const s = attach(village(), [
        {kind: 'win', goal: 2, progress: 1, reward: 'village_horn'},
        {kind: 'repair', progress: 1, reward: 'favor_envelope'},
        {kind: 'towerUpgrade', progress: 1, reward: 'liang_essence', claimed: true}
    ]);
    prepareTestOpening(s);
    applyCommand(s, {type: 'NIGHT'});
    const f = savedSession(s), g = f.open();
    const expected = ['village_horn', 'favor_envelope', 'liang_essence'];
    for (const day of [g.state.dailyTasks, g.state.night.returnPoint.dailyTasks]) {
        assert.deepEqual(day.tasks.map(t => t.reward), expected);
        assert.deepEqual(day.tasks.map(t => [t.progress, t.claimed]), [[1,false],[1,false],[1,true]]);
    }
    g.villageItems.saveItems({airdrop_pager: 2, gate_kit: 1});
    g.pause('CHOICE');
    g.abandonNight('VILLAGE', g.battle);
    assert.equal(g.state.phase, 'DAY');
    g.claimTask('repair', today);
    assert.deepEqual(f.open().villageItems.backpack().items, {airdrop_pager: 2, gate_kit: 1, favor_envelope: 1});
});

test('关系红包保留奖励，原建设不再计分，只认后续胜利，每天一次', () => {
    const s = attach(village(), [{kind:'win'}, {kind:'repair', reward:'liang_essence'}, {kind:'houseBuild'}]);
    s.legacy.lastRationDate = today;
    const f = savedSession(s), g = f.open();
    g.villageItems.saveItems({favor_envelope: 2});
    const use = {id:'favor_envelope',kind:'repair',date:today};
    g.useVillageItem({...use,kind:'win'});
    assert.equal(g.villageItems.backpack().items.favor_envelope, 2);
    g.useVillageItem(use);
    const reloaded = f.open(), t = reloaded.state.dailyTasks.tasks[1];
    assert(t.favor, g.error);
    assert.equal(t.reward,'liang_essence');
    creditTaskCommand(s, reloaded.state, {type:'REPAIR'}, today);
    creditTaskVictory(reloaded.state, today, {outcome:'LOSE'}, {});
    creditTaskVictory(reloaded.state, tomorrow, {outcome:'WIN'}, {});
    assert.equal(t.progress,0);
    creditTaskVictory(reloaded.state, today, {outcome:'WIN'}, {});
    assert.equal(t.progress,1);
    assert.equal(reloaded.state.dailyTasks.tasks[0].progress, 1);
    reloaded.claimTask('repair', today);
    const after = f.open();
    after.useVillageItem({...use,kind:'houseBuild'});
    assert.deepEqual(after.villageItems.backpack().items, {favor_envelope:1,liang_essence:1});
    assert.equal(after.state.dailyTasks.tasks[2].favor,undefined);
    assert(!validDailyTaskDay({...s.dailyTasks,tasks:[{...t, kind:'houseBuild'},t]}));
});

test('关系红包拒绝跨日确认，重试不重复扣除，部分进度从零重新计算', () => {
    const s = attach(village(), [{kind:'kills',goal:9,progress:3,reward:'monster_incense'}]);
    s.legacy.lastRationDate = today;
    const f = savedSession(s), g = f.open(), write = f.port.write;
    const use = {id:'favor_envelope',kind:'kills',date:today};
    g.villageItems.saveItems({favor_envelope: 2});
    f.port.write = () => { throw Error('lost'); };
    g.useVillageItem(use);
    assert(g.saves.pending);
    f.port.write = write;
    g.retry();
    const active = f.open(), task = active.state.dailyTasks.tasks[0];
    assert(task.favor && task.progress === 0);
    creditTaskVictory(active.state,today,{outcome:'WIN'},{});
    assert.equal(task.progress, 9);
    f.next();
    active.state.dailyTasks = {...s.dailyTasks, date:tomorrow};
    active.useVillageItem(use);
    assert.equal(active.villageItems.backpack().items.favor_envelope,1);
    assert(!active.state.dailyTasks.tasks[0].favor);
    active.useVillageItem({...use,date:tomorrow});
    assert.equal(active.villageItems.backpack().items.favor_envelope,undefined);
});

test('不足三项只给实际生成的消耗品，抽奖不挤占任务及村庄随机流', () => {
    const s = village(); s.coins = 0;
    s.towers.forEach(t => { t.kind = null; t.level = 0; });
    const snapshot = clone(s);
    prepareDailyTasks(s,today);
    prepareDailyTasks(snapshot,today);
    assert.deepEqual(s.dailyTasks,snapshot.dailyTasks);
    assert(s.dailyTasks.tasks.length < 3);
    assert(s.dailyTasks.tasks.every(task => DAILY_TASKS.pool.includes(task.reward)));
});
