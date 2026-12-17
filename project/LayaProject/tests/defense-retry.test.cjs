const { test } = require('node:test');
const assert = require('node:assert/strict');
const read = file => require(require('node:path').join(process.env.DAIDAI_TEST_BUILD, file));
const { createGame } = read('game/VillageRules');
const { prepareTestOpening, setTestWave, grantTestHeroes } = read('game/TestTools');
const { HERO_CARD_ROSTER, HERO_CARDS } = read('config/HeroCardConfig');
const { REWIND } = read('config/ShopConfig');
const { SaveStore, canonical, crc32 } = read('storage/SaveStore');
const { GameSession } = read('game/GameSession');
const { validDailyTaskDay } = read('game/DailyTaskState');
const { VILLAGE_ITEM_KEYS } = read('storage/VillageItemStorage');
const { validateCurrentSave } = read('storage/StateValidation');
const { naturalBattleLighting } = read('game/EnemySeed');
const day = '2026-12-17';
const keys = ['daidai_village.save.a', 'daidai_village.save.b'];
function start(wave) {
    const state = createGame(33);
    prepareTestOpening(state);
    setTestWave(state, wave);
    state.legacy.lastRationDate = day;
    return state;
}
function fixture(state) {
    const data = new Map();
    let stop;
    const port = {
        read: k => data.get(k) ?? null, remove: k => data.delete(k),
        write(k, v) {
            if (k === stop) throw new Error('interrupted');
            data.set(k, v);
        }
    };
    const store = new SaveStore(port);
    store.inspect(); store.prepare(state, 'NORMAL', true); store.commit();
    const open = () => {
        const game = new GameSession(new SaveStore(port), () => day);
        game.loadOrCreateVillage();
        assert.equal(game.error, '');
        return game;
    };
    return { data, open, port, fail(k) { stop = k; } };
}
function lose(game) {
    assert(game.battle, game.error);
    game.battle.gate = 0;
    game.update(.2);
}
test('首波反复失守全员计龄，寿终保留合照、卡片和引导，无英雄也能再战', () => {
    const s = start(1);
    grantTestHeroes(s);
    const active = s.selectedHeroes[0];
    s.heroCards.cards[active] = 4;
    const f = fixture(s);
    for (let i = 1; i <= HERO_CARDS.startingYears; i++) {
        const g = f.open();
        g.command({ type: 'NIGHT' });
        assert.equal(g.state.night.mapLighting, naturalBattleLighting(s));
        lose(g);
        const n = f.open().state;
        assert.equal(n.gate, 1);
        assert.equal(n.defeats, i);
        for (const field of ['day','completed','legacy','population','stats','wave','rng','coins','openingGuide','towers'])
            assert.deepEqual(n[field], s[field]);
        assert.deepEqual(n.heroCards.cards, s.heroCards.cards);
        assert.deepEqual(n.heroCards.generations, s.heroCards.generations);
        if (i < HERO_CARDS.startingYears) {
            for (const { actorId } of HERO_CARD_ROSTER) {
                const life = n.heroCards.living[actorId];
                assert.equal(life.lived, i);
                assert.equal(life.years, HERO_CARDS.startingYears - i);
            }
        } else {
            assert.deepEqual(n.selectedHeroes, []);
            assert.deepEqual(n.heroCards.living, {});
            assert.match(n.summary, /寿终/);
        }
    }
    const g = f.open();
    g.command({ type: 'NIGHT' });
    assert(g.battle, g.error);
    g.battle.outcome = 'WIN';
    g.finishBattle(g.battle, structuredClone(g.state));
    assert.equal(f.open().state.completed, 1);
    assert.equal(g.state.day, 2);
    assert.equal(g.state.defeats, HERO_CARDS.startingYears);
});

for (const stop of [...keys, VILLAGE_ITEM_KEYS.backpack, null]) {
    test('正式失守已用磁带、已扣弹药和计龄各一次，跨中断续接 ' + stop, () => {
        const s = start(28);
        s.ammoLevels.PEA = 1;
        s.towers[0].kind = 'PEA';
        s.ammoSupply = { PEA: 1, SLOW: 0, PIERCE: 0 };
        s.chickenStreak = { target: 7, wins: 3, shown: 3 };
        s.xuyongExpress = { orders: 3, delivered: 1 };
        s.dailyTasks = { date: day, tasks: [{ kind: 'win', goal: 2, progress: 1, reward: 'village_horn', claimed: false }] };
        s.handaNightReady = true;
        s.lastSpecialDay = s.day;
        const f = fixture(s), initial = f.open();
        initial.villageItems.saveItems({ [REWIND.id]: 2 });
        initial.command({ type: 'NIGHT', battleItem: REWIND.id });
        for (let i = 0; i < 200 && initial.state.ammoSupply.PEA; i++) initial.update(.2);
        assert.equal(initial.state.ammoSupply.PEA, 0);
        const g = f.open(), b = g.battle;
        b.spawn('enemy_raider', b.road.length * .6, b.enemies.length + 1);
        assert(g.useBattleItem(b));
        b.loot.drops.push({ id: 'not_to_be_credited' });
        b.expressDrops.drops.set(10, { seq: 10, at: { x: 0, y: 0 } });
        f.fail(stop);
        lose(g);
        if (stop) {
            assert(g.saves.pending, g.error);
            assert.equal(g.state.defeats, 0);
            f.fail();
            // 首槽已有候选时模拟断电重启，无候选时原地重试同一笔。
            if ([...f.data.values()].some(v => v === g.saves.pending.raw)) f.open();
            else g.retry();
        }
        const reopened = f.open(), n = reopened.state;
        assert.equal(n.phase, 'DAY');
        assert.equal(n.gate, 1);
        assert.equal(n.defeats, 1);
        assert.equal(n.heroCards.living[s.selectedHeroes[0]].lived, 1);
        assert.equal(n.ammoSupply.PEA, 0);
        assert.equal(n.handaNightReady, undefined);
        assert.equal(n.battleLoot, undefined);
        assert.equal(n.chickenStreak.failed, true);
        for (const field of ['dailyTasks','lastSpecialDay','xuyongExpress','coins','completed','rng','wave','population'])
            assert.deepEqual(n[field], s[field]);
        assert.equal(reopened.villageItems.backpack().items[REWIND.id], 1);
        reopened.acknowledgeChickenStreak(n.chickenStreak);
        reopened.command({ type: 'NIGHT' });
        assert.match(reopened.error, /樱桃弹/);
        reopened.command({ type: 'NIGHT', useCherryForEmpty: true });
        assert(reopened.battle, reopened.error);
        assert.equal(f.open().villageItems.backpack().items[REWIND.id], 1);
    });
}
test('未使用的战斗道具不扣，终点宝箱仍可领，重试同一首领', () => {
    const s = start(24);
    s.chickenStreak = { target: 7, wins: 7, shown: 7 };
    const f = fixture(s), g = f.open();
    g.villageItems.saveItems({ [REWIND.id]: 1 });
    g.command({ type: 'NIGHT', battleItem: REWIND.id });
    lose(g);
    const saved = f.open();
    assert.equal(saved.villageItems.backpack().items[REWIND.id], 1);
    assert.deepEqual(saved.state.chickenStreak, s.chickenStreak);
    assert.deepEqual(saved.state.wave, s.wave);
    saved.claimChickenStreak(saved.state.chickenStreak);
    assert.equal(f.open().state.chickenStreak, undefined);
});

test('分区往返、未知版本和错区损坏分开处理，双槽不回退覆盖未来数据', () => {
    const s = start(23), f = fixture(s);
    const raw = f.data.get(keys[0]);
    const envelope = JSON.parse(raw);
    assert.equal(envelope.schemaVersion, 10);
    assert.equal(Object.keys(envelope.payload).length, 13);
    assert.deepEqual(f.open().state, s);
    for (const [mutate, expected] of [
        [p => p.heroes.version++, 'incompatible'],
        [p => p.newEvent = { version: 1, data: {} }, 'incompatible'],
        [p => p.heroes.data.newField = true, 'incompatible'],
        [p => delete p.streak, 'recover'],
        [p => p.heroes.data.coins = 1000, 'recover'],
        [p => p.progress.data.defeats = -1, 'recover'],
        [p => p.heroes.data.heroCards.living[s.selectedHeroes[0]].lived = s.completed + 1, 'recover']
    ]) {
        const { checksum, ...body } = JSON.parse(raw);
        body.revision++;
        mutate(body.payload);
        const candidate = canonical({ ...body, checksum: crc32(canonical(body)) });
        f.data.set(keys[1], candidate);
        assert.equal(new SaveStore(f.port).inspect().kind, expected, String(mutate));
        assert.equal(f.data.get(keys[1]), candidate);
    }
    assert.throws(() => validateCurrentSave({ ...s, defeats: Number.MAX_SAFE_INTEGER }));
    assert(!validDailyTaskDay({ date: day, tasks: [{ kind: 'win', goal: 1, progress: 0, reward: 'gate_kit', claimed: false }] }));
});
