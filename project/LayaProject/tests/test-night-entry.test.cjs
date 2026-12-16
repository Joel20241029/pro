const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const compiled = process.env.DAIDAI_TEST_BUILD;
const { GameSession } = require(path.join(compiled, 'game/GameSession.js'));
const { SaveStore } = require(path.join(compiled, 'storage/SaveStore.js'));
const { WechatPlatform } = require(path.join(compiled, 'platform/WechatPlatform.js'));
const { HERO_CARD_ROSTER } = require(path.join(compiled, 'config/HeroCardConfig.js'));
const { heroDiscovered } = require(path.join(compiled, 'game/HeroCollection.js'));
const { generateWave } = require(path.join(compiled, 'game/WaveGenerator.js'));
const { BattleSimulation } = require(path.join(compiled, 'game/BattleSimulation.js'));
const { createGame } = require(path.join(compiled, 'game/VillageRules.js'));
const { TEST_SYSTEM_WAVE } = require(path.join(compiled, 'game/TestTools.js'));
const { BUTTON_RABBIT_KIND, ENEMIES, FIXED_ENEMY_MOTION, QUICK_ENEMY_SPEED, REDUCED_ENEMY_MOVEMENT } = require(path.join(compiled, 'config/EnemyConfig.js'));
const { RULE } = require(path.join(compiled, 'config/RuleConfig.js'));
const { validateState } = require(path.join(compiled, 'storage/StateValidation.js'));

test('trial jumps to wave 30 in its own save and keeps the cloud leaderboard read-only', () => {
    const values = new Map();
    const messages = [];
    let environment = 'release';
    global.wx = {
        getAccountInfoSync: () => ({ miniProgram: { envVersion: environment } }),
        getAppBaseInfo: () => ({ SDKVersion: '3.18.0' }),
        getGameLogManager: () => ({ log() {} }),
        getStorageInfoSync: () => ({ keys: [...values.keys()] }),
        getStorageSync: key => values.get(key),
        setStorageSync: (key, value) => values.set(key, value),
        removeStorageSync: key => values.delete(key),
        getOpenDataContext: () => ({ canvas: { style: {} }, postMessage: message => messages.push(message) })
    };
    const open = () => {
        const platform = new WechatPlatform();
        const game = new GameSession(new SaveStore(platform), () => '2026-11-26', platform.testEntryEnabled);
        game.load();
        return { platform, game };
    };
    const release = open();
    release.game.newVillage();
    assert.equal(release.game.testEntryEnabled, false);
    const normal = new Map(values);
    release.game.jumpToTestNight();
    release.game.runTestAction({ type: "coins", amount: 500 });
    release.game.runTestAction({ type: "wave", wave: 50 });
    release.game.runTestAction({ type: "gate" });
    release.game.runTestAction({ type: "hero", hero: HERO_CARD_ROSTER[0].actorId });
    release.game.runTestAction({ type: "boss", kind: "enemy_chief" });
    assert.equal(release.game.state.day, 1);
    assert.equal(release.game.testGateInvulnerable, false);
    assert.deepEqual(values, normal);
    assert.deepEqual(release.game.state.heroCards.living, {});
    release.platform.syncBestNight(3);
    assert.deepEqual(messages.splice(0), [{ bestNight: 3 }]);

    environment = 'trial';
    const trial = open();
    assert.equal(trial.game.testEntryEnabled, true);
    assert.equal(trial.game.boot.kind, 'new');
    trial.game.newVillage();
    assert(trial.game.state.coins < 500);
    const { population, towers } = structuredClone(trial.game.state);
    trial.game.pause('CHOICE');
    trial.game.jumpToTestNight();
    assert.equal(trial.game.state.day, 1);
    trial.game.resume('CHOICE');
    trial.game.jumpToTestNight();
    const { state, error } = trial.game;
    assert.equal(error, '');
    assert.deepEqual([state.day, state.completed, state.coins], [30, 29, 500]);
    assert.deepEqual(state.population, population);
    assert.deepEqual(state.towers, towers);
    assert.deepEqual(Object.keys(state.heroCards.living), HERO_CARD_ROSTER.map(hero => hero.actorId));
    for (const hero of HERO_CARD_ROSTER) {
        assert(heroDiscovered(state, hero.actorId));
        assert.equal(state.heroCards.living[hero.actorId].stars, 1);
    }
    assert.deepEqual(state.selectedHeroes, []);
    assert(state.wave.entries.length > 0);
    assert.deepEqual(open().game.state, state);
    for (const [key, value] of normal) assert.equal(values.get(key), value);

    trial.platform.syncBestNight(state.legacy.bestNight);
    trial.platform.postRanking({ showRanking: true, bestNight: state.legacy.bestNight }, 'test-1');
    trial.platform.postRanking({ refreshRanking: true, bestNight: state.legacy.bestNight }, 'test-1');
    assert.deepEqual(messages, [
        { showRanking: true, diagnosticRequest: 'test-1' },
        { refreshRanking: true, diagnosticRequest: 'test-1' }
    ]);

    const late = structuredClone(state);
    late.day = 42; late.completed = late.legacy.bestNight = 41;
    late.wave = generateWave(late);
    trial.game.saves.prepare(late);
    trial.game.saves.commit();
    const reloaded = open().game;
    reloaded.jumpToTestNight();
    assert.equal(reloaded.error, '');
    const wave = reloaded.state.wave;
    const heroes = structuredClone(reloaded.state.heroCards.living);
    reloaded.jumpToTestNight();
    assert.deepEqual(reloaded.state.wave, wave);
    assert.deepEqual(reloaded.state.heroCards.living, heroes);
    for (const [key, value] of normal) assert.equal(values.get(key), value);
});

const bossTrials = [
    ['南楼大叔', 'enemy_chief', 12, battle => battle.enemies.some(enemy => enemy.kind === BUTTON_RABBIT_KIND)],
    ['滨湖大耍', 'enemy_commander', 24, battle =>
        battle.deployedHeroes.some(hero => battle.princessCharm.mark(hero, battle.tick - 1))],
    ['泥根桩', 'enemy_wolfking', 36, battle => !!battle.stumpMud.at(battle.tick - 1)],
    ['突突老田', 'enemy_tuskking', 48, battle => !!battle.tractorRumble.at(battle.tick - 1)],
    ['歪门脸', 'enemy_shaman', 60, battle => !!battle.floatfaceShift.effect]
];

for (const [name, kind, wave, observe] of bossTrials) {
    test(`${name} solo trial spawns at the start, runs its mechanic and returns without saving`, () => {
        const values = new Map();
        const port = { read: key => values.get(key) ?? null, write: (key, value) => values.set(key, value), remove: key => values.delete(key) };
        const saves = new SaveStore(port);
        saves.inspect();
        saves.prepare(createGame(304));
        saves.commit();
        const game = new GameSession(saves, () => '2026-12-09', true);
        game.load();
        game.pause('CHOICE');
        const original = new Map(values);
        const opening = structuredClone(game.state.openingGuide);
        game.runTestAction({ type: 'boss', kind });
        assert.equal(game.error, '');
        assert(game.bossTrialActive && game.temporaryTestActive);
        assert.equal(game.state.day, wave);
        assert.deepEqual(game.state.wave.entries.map(({ kind, tick }) => [kind, tick]), [[kind, 0]]);
        assert.equal(game.state.openingGuide.complete, true);
        assert(game.state.selectedHeroes.length > 0);
        game.command({ type: 'NIGHT' });
        const battle = game.battle;
        assert(battle);
        battle.step();
        assert.deepEqual(battle.enemies.map(enemy => enemy.kind), [kind]);
        const [boss] = battle.enemies;
        while (!observe(battle, boss) && !battle.outcome && battle.tick < 12000) battle.step();
        assert(observe(battle, boss), `${name} mechanic was not observed`);
        game.runTestAction({ type: 'return' });
        assert.equal(game.bossTrialActive, false);
        assert.equal(game.state.day, 1);
        assert.deepEqual(game.state.openingGuide, opening);
        assert.deepEqual(values, original);
    });
}

test('boss trials refresh same-wave plans and keep test options isolated from the original village', () => {
    const values = new Map();
    const port = { read: key => values.get(key) ?? null, write: (key, value) => values.set(key, value), remove: key => values.delete(key) };
    const game = new GameSession(new SaveStore(port), () => '2026-12-09', true);
    game.load();
    game.newVillage();
    game.runTestAction({ type: 'boss', kind: 'enemy_raider' });
    assert.match(game.error, /测试首领不存在/);
    assert.equal(game.temporaryTestActive, false);
    game.runTestAction({ type: 'wave', wave: 36 });
    const noBoss = structuredClone(game.state);
    noBoss.wave.entries = noBoss.wave.entries.filter(enemy => enemy.kind !== 'enemy_wolfking');
    noBoss.wave.budget -= ENEMIES.enemy_wolfking.cost;
    game.saves.prepare(noBoss);
    game.saves.commit();
    game.load();
    const original = new Map(values);
    const originalWave = structuredClone(game.state.wave);
    game.runTestAction({ type: 'gate' });
    game.runTestAction({ type: 'boss', kind: 'enemy_wolfking' });
    assert(game.bossTrialActive);
    assert.equal(game.testGateInvulnerable, false);
    assert.equal(game.state.wave.entries.length, 1);
    const solo = game.state;
    game.runTestAction({ type: 'boss', kind: 'enemy_chief' });
    game.runTestAction({ type: 'wave', wave: 12 });
    game.runTestAction({ type: 'hero', hero: HERO_CARD_ROSTER[0].actorId });
    assert.equal(game.state, solo);
    game.runTestAction({ type: 'gate' });
    assert(game.testGateInvulnerable);
    game.runTestAction({ type: 'gate' });
    game.runTestAction({ type: 'return' });
    assert(game.testGateInvulnerable);
    assert.deepEqual(game.state.wave, originalWave);
    assert.deepEqual(values, original);
});

test('test tools use the test save and keep exact backward jumps available without rewriting incompatible progress', () => {
    const values = new Map();
    const port = { read: key => values.get(key) ?? null,
        write: (key, value) => values.set(key, value), remove: key => values.delete(key) };
    const game = new GameSession(new SaveStore(port), () => '2026-12-03', true);
    game.load();
    game.newVillage();
    game.pause('CHOICE');
    const initialCoins = game.state.coins;
    game.runTestAction({ type: 'coins', amount: 500 });
    assert.equal(game.state.coins, initialCoins + 500);
    game.pause('BACKGROUND');
    game.runTestAction({ type: 'coins', amount: 500 });
    assert.equal(game.state.coins, initialCoins + 500);
    game.resume('BACKGROUND');
    game.runTestAction({ type: 'systems' });
    assert.equal(game.state.day, TEST_SYSTEM_WAVE);
    assert.deepEqual(game.state.tactics.extraSlots, [null, null]);
    assert.equal(game.state.iceAmmoUnlocked, true);

    game.runTestAction({ type: 'skills' });
    const { TACTICS } = require(path.join(compiled, 'config/TacticConfig.js'));
    assert.deepEqual(game.state.tactics.learned, TACTICS.map(tactic => tactic.id));
    assert.deepEqual(Object.keys(game.state.patrol.skillCards.skills), ['spin']);
    assert.equal(game.state.heroCards.starter, true);
    const hero = HERO_CARD_ROSTER.at(-1).actorId;
    game.runTestAction({ type: 'heroes' });
    assert.equal(Object.keys(game.state.heroCards.living).length, HERO_CARD_ROSTER.length);
    game.command({ type: 'SET_HERO_TEAM', ids: [hero] });
    for (const wave of [10, 20, 30, 50, 100, 12, 100]) {
        game.runTestAction({ type: 'wave', wave });
        assert.equal(game.state.day, wave);
        assert.equal(game.state.completed, wave - 1);
        assert.equal(game.temporaryTestActive, false);
    }
    const late = structuredClone(game.state);
    late.heroCards.living[hero].lived = 40;
    game.saves.prepare(late);
    game.saves.commit();
    game.load();
    const original = new Map(values);
    game.runTestAction({ type: 'wave', wave: 10 });
    assert.equal(game.error, '');
    assert.equal(game.state.day, 10);
    assert.equal(game.temporaryTestActive, true);
    assert.deepEqual(game.state.selectedHeroes, [hero]);
    game.runTestAction({ type: 'coins', amount: 5000 });
    assert.equal(game.state.coins, initialCoins + 5500);
    assert.deepEqual(values, original);
    game.runTestAction({ type: 'return' });
    assert.equal(game.temporaryTestActive, false);
    assert.equal(game.state.day, 100);
    assert.equal(game.state.heroCards.living[hero].lived, 40);
    assert.equal(game.state.coins, initialCoins + 500);
    assert.deepEqual(values, original);
});

test('hero trial keeps the chosen wave, removes towers and protects the gate only in the isolated village', () => {
    const values = new Map();
    const port = { read: key => values.get(key) ?? null,
        write: (key, value) => values.set(key, value), remove: key => values.delete(key) };
    const game = new GameSession(new SaveStore(port), () => '2026-12-03', true);
    game.load();
    game.newVillage();
    game.runTestAction({ type: 'wave', wave: 30 });
    const original = new Map(values);
    const { towers, wave, population } = structuredClone(game.state);
    assert(towers.some(tower => tower.kind));

    // 单人攻击型试战沿用曹大壮，辅助四辈儿的陪练由专用用例验证。
    const hero = require(path.join(compiled, 'config/CaodazhuangHeroConfig.js')).CAODAZHUANG.actorId;
    game.runTestAction({ type: 'hero', hero });
    assert(game.temporaryTestActive && game.heroTrialActive);
    assert.deepEqual(game.state.wave, wave);
    assert.deepEqual(game.state.selectedHeroes, [hero]);
    assert.deepEqual(Object.keys(game.state.heroCards.living), [hero]);
    assert.equal(game.state.openingGuide.complete, true);
    assert.deepEqual(game.state.towers, towers.map(() => ({ kind: null, level: 0 })));
    game.command({ type: 'TOWER', kind: towers[0].kind, index: 0 });
    assert.match(game.error, /无法建塔/);

    game.command({ type: 'NIGHT' });
    const battle = game.battle;
    assert(battle?.testGateInvulnerable);
    assert.equal(battle.base.night.activeHero, hero);
    assert(battle.base.towers.every(tower => tower.kind === null));
    const gate = battle.gate;
    while (!battle.enemies.length) battle.step();
    battle.enemies[0].progress = battle.road.length;
    battle.step();
    assert.equal(battle.gate, gate);
    assert(battle.feedback.some(event => event.type === 'gate' && event.blocked));
    game.runTestAction({ type: 'gate' });
    assert(battle.testGateInvulnerable);
    for (let frame = 0; frame < 2000 && game.state.phase === 'NIGHT'; frame++) game.update(.1);
    assert.equal(battle.outcome, 'WIN');
    assert.equal(game.state.phase, 'DAY');
    assert.equal(game.state.population.notice, undefined);
    assert.deepEqual(game.state.population, population);
    assert.deepEqual(values, original);

    game.pause('CHOICE');
    game.runTestAction({ type: 'return' });
    assert.equal(game.state.phase, 'DAY');
    assert.equal(game.heroTrialActive, false);
    assert.equal(game.testGateInvulnerable, false);
    assert.deepEqual(game.state.towers, towers);
    assert.deepEqual(game.state.selectedHeroes, []);
    assert.deepEqual(values, original);
});

test('test gate switch protects the real touch-gate outcome and can be disabled in the same battle', () => {
    const values = new Map();
    const port = { read: key => values.get(key) ?? null, write: (key, value) => values.set(key, value) };
    const game = new GameSession(new SaveStore(port), () => '2026-12-03', true);
    game.load();
    game.newVillage();
    game.runTestAction({ type: 'gate' });
    game.command({ type: 'NIGHT' });
    const battle = game.battle;
    assert(battle?.testGateInvulnerable);
    const gate = battle.gate;
    while (!battle.enemies.length) battle.step();
    const enemy = structuredClone(battle.enemies[0]);
    enemy.progress = battle.road.length;
    battle.enemies = [structuredClone(enemy)];
    battle.step();
    assert.equal(battle.gate, gate);
    assert(battle.feedback.some(event => event.type === 'gate' && event.blocked));
    game.pause('CHOICE');
    game.runTestAction({ type: 'gate' });
    battle.enemies = [structuredClone(enemy)];
    battle.step();
    assert(battle.gate < gate);
    assert(battle.feedback.some(event => event.type === 'gate' && !event.blocked));
    game.runTestAction({ type: 'repair' });
    assert.equal(battle.gate, gate);
});

test('new-night clock slows the run without reintroducing per-wave or affix movement and gate scaling', () => {
    const values = new Map();
    const port = { read: key => values.get(key) ?? null,
        write: (key, value) => values.set(key, value), remove: key => values.delete(key) };
    const game = new GameSession(new SaveStore(port), () => '2026-12-03', true);
    game.load();
    game.newVillage();
    game.runTestAction({ type: 'wave', wave: 30 });
    game.runTestAction({ type: 'hero', hero: HERO_CARD_ROSTER.find(entry => entry.actorId === 'Hero:xuchao').actorId });
    game.command({ type: 'NIGHT' });
    const battle = game.battle;
    assert.equal(battle.normalPace, 2.4);
    const oneSecond = () => { for (let frame = 0; frame < 60; frame++) game.update(1 / 60); };
    oneSecond();
    assert.equal(battle.tick, 48);
    for (let frame = 0; frame < 600 && !game.patrolDragReady; frame++) game.update(1 / 60);
    assert(game.patrolDragReady);
    game.setPatrolAiming(true);
    const tick = battle.tick;
    oneSecond();
    assert.equal(battle.tick, tick + 24);
    game.pause('USER');
    oneSecond();
    assert.equal(battle.tick, tick + 24);

    const old = structuredClone(battle.base);
    delete old.night.paceRules;
    delete old.night.heroMovementRules;
    delete old.night.heroRepositionRules;
    delete old.night.heroDecisionRules;
    delete old.night.combatRules;
    delete old.night.enemyMovementRules;
    delete old.night.lizardChargeRules;
    delete old.night.heroSkills;
    delete old.night.xuchao?.arrival;
    assert.equal(new BattleSimulation(old).normalPace, 3);
    validateState(old);
    const invalid = structuredClone(battle.base);
    invalid.night.paceRules = 'UNKNOWN';
    assert.throws(() => validateState(invalid), /节拍无效/);

    const run = (day, affix, kind, version = 'current') => {
        const saved = structuredClone(version === 'legacy' ? old : battle.base);
        if (version !== 'current') {
            delete saved.night.enemyMovementRules;
            delete saved.night.lizardChargeRules;
        }
        if (version === 'fixed') delete saved.night.combatRules;
        saved.day = day;
        saved.wave.affix = affix;
        const b = new BattleSimulation(saved);
        b.cursor = b.base.wave.entries.length;
        b.spawn(kind, b.road.length, 73);
        const enemy = b.enemies[0];
        const before = b.gate;
        b.step();
        assert(b.feedback.some(event => event.type === 'gate'));
        return { hp: enemy.maxHp, speed: enemy.speed * b.normalPace, gate: before - b.gate };
    };
    assert.equal(battle.base.night.enemyMovementRules, REDUCED_ENEMY_MOVEMENT.rule);
    for (const [kind, stats] of Object.entries(FIXED_ENEMY_MOTION)) {
        const first = run(30, 'NONE', kind), late = run(100, 'STURDY', kind);
        const previous = run(30, 'NONE', kind, 'quick');
        assert(Math.abs(previous.speed - QUICK_ENEMY_SPEED[kind]) < 1e-9);
        assert(Math.abs(first.speed - previous.speed * .8) < 1e-9);
        assert(Math.abs(run(30, 'NONE', kind, 'fixed').speed - stats.speed) < 1e-9);
        assert.deepEqual([first.speed, first.gate], [late.speed, stats.gate]);
        assert.equal(first.hp, previous.hp);
        assert.equal(late.gate, stats.gate);
        assert(late.hp > first.hp);
        assert.notEqual(run(30, 'NONE', kind, 'legacy').speed, run(100, 'STURDY', kind, 'legacy').speed);
    }

    const reinforcements = new BattleSimulation(battle.base);
    reinforcements.cursor = reinforcements.base.wave.entries.length;
    const progress = 24;
    reinforcements.spawn('enemy_chief', progress, 73);
    reinforcements.tick = RULE.summonTicks[0];
    reinforcements.step();
    const summoned = reinforcements.enemies.filter(e => e.kind === 'enemy_raider');
    const expected = QUICK_ENEMY_SPEED.enemy_raider * .8 * RULE.step / reinforcements.normalPace;
    assert.equal(summoned.length, 2);
    for (const enemy of summoned) assert(Math.abs(enemy.progress - progress - expected) < 1e-9);
});
