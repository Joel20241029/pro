const { test } = require('node:test');
const assert = require('node:assert/strict');
const read = name => require(process.env.DAIDAI_TEST_BUILD + '/' + name + '.js');
const { prepareTestOpening, setTestWave } = read('game/TestTools');
const { GameSession } = read('game/GameSession');
const { SaveStore } = read('storage/SaveStore');
const { validateState } = read('storage/StateValidation');
const { VILLAGE_ITEM_KEYS } = read('storage/VillageItemStorage');
const { PERMIT } = read('config/ShopConfig');
const { TACTICS, DEFAULT_TACTIC: speed, RAGE_TACTIC: rage, BLAST_TACTIC: blast, GROUP_CHAT_TACTIC: group,
    SHIELD_TACTIC: shield, DRAGON_POISON_TACTIC: poison, SPLIT_TACTIC: split } = read('config/TacticConfig');
const { tacticClock } = read('game/Tactics');
const carry = { type: 'NIGHT', battleItem: PERMIT.id };
const stock = g => g.villageItems.backpack().items[PERMIT.id] ?? 0;

function village(ids, day = 34) {
    const disk = new Map(), fault = {};
    const port = { read: k => disk.get(k) ?? null, remove: k => disk.delete(k), write(k, v) {
        disk.set(k, v);
        if (k === fault.after) throw Error('interrupted write');
    }};
    const open = () => { const g = new GameSession(new SaveStore(port), () => '2026-12-16'); g.load(); return g; };
    const g = open();
    g.newVillage();
    prepareTestOpening(g.state);
    setTestWave(g.state, day);
    g.state.legacy.lastRationDate = '2026-12-16';
    g.state.coins = 200;
    g.state.selectedHeroes = [];
    g.state.tactics.learned = [...new Set([...g.state.tactics.learned, ...ids.filter(Boolean)])];
    g.state.tactics.equipped = ids[0];
    g.state.tactics.extraSlots = ids.slice(1);
    return { g, open, fault };
}

function start(ids = [speed, rage]) {
    const v = village(ids), { g } = v;
    g.buyItem(PERMIT.id);
    g.buyItem(PERMIT.id);
    g.command(carry);
    assert.ok(g.battle, g.error);
    return { ...v, b: g.battle };
}

function target(b, progress = 280) {
    b.spawn('enemy_raider', progress, b.enemies.length + 1, 0);
    return Object.assign(b.enemies.at(-1), { hp: 10000, maxHp: 10000, speed: 0 });
}

test('特批条守住 18 波起每张 20，空槽与未达门槛不能携带，不需要英雄', () => {
    const { g } = village([speed, null], 18);
    g.buyItem(PERMIT.id);
    assert.match(g.error, /18/);
    assert.equal(stock(g), 0);
    setTestWave(g.state, 19);
    g.buyItem(PERMIT.id);
    assert.equal(g.state.coins, 180, g.error);
    g.command(carry);
    assert.equal(g.state.phase, 'DAY');
    assert.match(g.error, /两种/);
    g.state.tactics.learned.push(rage);
    g.state.tactics.extraSlots = [rage];
    g.command(carry);
    assert.ok(g.battle, g.error);
    assert.equal(g.battle.battleItemReady, false);
    validateState(g.state);
    const bad = structuredClone(g.state);
    bad.tactics.extraSlots = bad.night.extraSlots = [null];
    assert.throws(() => validateState(bad), /战斗道具/);
});

test('全部 72 种顺序均可同时发动，两招独立递减，任一先结束都不能补第三招', () => {
    let pairs = 0;
    for (const a of TACTICS) for (const c of TACTICS) {
        if (a.id === c.id) continue;
        const other = TACTICS.find(t => ![a.id, c.id].includes(t.id));
        const { b } = start([a.id, c.id, other.id]);
        b.base.wave.entries = [];
        b.patrol = null;
        b.base.towers.forEach(t => t.kind = null);
        for (let k = 0; k < 5; k++) target(b, 250 + 12 * k);
        const at = b.road.pointAt(280), pair = a.name + ' → ' + c.name;
        assert.ok(b.bell(a.id, at), pair);
        b.step();
        const remaining = b.bellTicks;
        assert.equal(b.canCast(c.id), false, pair);
        assert.ok(b.useBattleItem(), pair);
        assert.equal(b.battleItemUsed, false);
        assert.equal(b.canCast(a.id), false);
        assert.ok(b.bell(c.id, at), pair);
        assert.ok(b.battleItemUsed);
        assert.equal(b.canCast(other.id), false, pair);
        assert.equal(b.bellTicks, remaining);
        const second = b.extraCast.bellTicks;
        b.step();
        assert.equal(tacticClock(b, a.effect).bellTicks, remaining - 1, pair);
        assert.equal(tacticClock(b, c.effect).bellTicks, second - 1, pair);
        assert.equal(b.gateProtected, [a.id, c.id].includes(shield));
        assert.equal(b.mindLocked, [a.effect, c.effect].includes('MIND_LOCK'));
        assert.equal(b.permitPending, false);
        assert.equal(b.useBattleItem(), false);
        for (let n = 0; b.bellTicks && !b.outcome && n < 1600; n++) {
            assert.equal(b.canCast(other.id), false, pair);
            b.step();
        }
        assert.ok(b.outcome || b.canCast(other.id), pair);
        assert.equal(b.extraCast, undefined, pair);
        pairs++;
    }
    assert.equal(pairs, 72);
});

test('群聊须有足够目标，埋弹先校验落点，取消瞄准和点空不扣次数', () => {
    const { g, b } = start([speed, group, blast]);
    g.bell(speed);
    assert.ok(g.useBattleItem(b));
    assert.equal(g.canCast(group), false);
    target(b); target(b);
    assert.ok(g.canCast(group));
    const left = b.usesLeftFor(b.tactics[2]);
    g.bell(blast);
    assert.ok(g.blastAiming);
    assert.equal(g.placeBlast({ x: -10, y: -10 }), false);
    g.bell(blast);
    assert.ok(!g.blastAiming && b.permitPending && !b.battleItemUsed);
    assert.equal(b.usesLeftFor(b.tactics[2]), left);
    g.bell(blast);
    assert.ok(g.placeBlast(b.road.pointAt(280)));
    assert.equal(b.usesLeftFor(b.tactics[2]), left - 1);
    assert.equal(b.permitAge, 0);
    assert.ok(b.battleItemUsed);
    b.extraCast.bellTicks = 1;
    b.step();
    assert.ok(b.feedback.some(e => e.type === 'blast'));
    assert.ok(!b.blastAt && b.bellTicks > 0);
});

test('首招结束时取消特批瞄准，不变成普通埋弹，下一招可重新申请', () => {
    const { g, b } = start([speed, blast, shield]);
    g.bell(speed);
    g.useBattleItem(b);
    g.bell(blast);
    assert.ok(g.blastAiming);
    b.bellTicks = 1;
    g.update(.08);
    assert.ok(!b.permitPending && !g.blastAiming && !b.battleItemUsed);
    assert.equal(g.placeBlast(b.road.pointAt(280)), false);
    g.bell(shield);
    assert.ok(g.useBattleItem(b));
    assert.ok(b.permitPending);
});

test('毒伤续时只影响卤汁，另一招最后一步仍保护城门', () => {
    for (const ids of [[shield, poison], [poison, shield]]) {
        const { b } = start(ids);
        const e = target(b); target(b);
        b.bell(ids[0]); b.useBattleItem(); b.bell(ids[1]);
        const p = tacticClock(b, 'DRAGON_POISON').bellTicks;
        tacticClock(b, 'GATE_INVULNERABLE').bellTicks = 1;
        e.hp = 0;
        const gate = b.gate;
        target(b, b.road.length);
        b.step();
        assert.equal(b.gate, gate);
        assert.equal(b.gateProtected, false);
        assert.equal(b.tactic.id, poison);
        assert.ok(b.bellTicks > p);
    }
});

test('暂停、同波重开、读档、回村均不扣，旧竹匾回调不能用在新一场', () => {
    const { g, b, open } = start([rage, split]);
    g.bell(rage); g.useBattleItem(b); g.bell(split);
    assert.ok(b.extraCast);
    const t = [b.bellTicks, b.extraCast.bellTicks, b.permitAge];
    g.pause('CHOICE'); g.update(.2);
    assert.deepEqual([b.bellTicks, b.extraCast.bellTicks, b.permitAge], t);
    g.abandonNight('RESTART'); g.resume('CHOICE');
    assert.ok(!g.battle.extraCast && !g.battle.battleItemUsed);
    g.bell(rage);
    assert.equal(g.useBattleItem(b), false);
    const loaded = open();
    assert.equal(stock(loaded), 2);
    assert.ok(!loaded.battle.battleItemUsed && !loaded.battle.permitPending);
    loaded.pause('CHOICE'); loaded.abandonNight(); loaded.resume('CHOICE');
    assert.equal(open().state.phase, 'DAY');
    assert.equal(stock(open()), 2);
});

test('胜败只扣成功施放的特批条，背包写后中断重试不重复扣', () => {
    for (const outcome of ['WIN', 'LOSE']) for (const mode of ['pending', 'used', 'retry']) {
        const { g, b, open, fault } = start();
        g.bell(speed); assert.ok(g.useBattleItem(b));
        if (mode !== 'pending') g.bell(rage);
        assert.equal(stock(g), 2);
        b.outcome = outcome;
        if (outcome === 'LOSE') b.gate = 0;
        if (mode === 'retry') fault.after = VILLAGE_ITEM_KEYS.backpack;
        g.finishBattle(b, structuredClone(g.state));
        if (mode === 'retry') {
            assert.ok(g.saves.pending, g.error);
            delete fault.after;
            g.retry();
        }
        assert.ok(!g.saves.pending, g.error);
        assert.equal(stock(open()), mode === 'pending' ? 2 : 1);
    }
});

test('双招先后结束均保留另一招及原冷却，不多算或少算一步', () => {
    for (const [first, second] of [[2, 7], [7, 2], [4, 4]]) {
        const { b } = start();
        b.bell(speed);
        b.step();
        b.useBattleItem();
        b.bell(rage);
        const cds = [b.cooldownFor(speed), b.cooldownFor(rage)];
        b.bellTicks = first;
        b.extraCast.bellTicks = second;
        for (let i = 1; i <= Math.max(first, second); i++) {
            b.step();
            assert.equal(tacticClock(b, 'ATTACK_SPEED')?.bellTicks ?? 0, Math.max(0, first - i));
            assert.equal(tacticClock(b, 'ATTACK_DAMAGE')?.bellTicks ?? 0, Math.max(0, second - i));
            assert.deepEqual([b.cooldownFor(speed), b.cooldownFor(rage)], cds.map(n => n - i));
        }
        assert.ok(b.battleItemUsed && !b.extraCast && !b.bellTicks);
        assert.ok(!b.canCast(speed) && !b.canCast(rage));
    }
});

test('齐射与塔塔发火顺序互换，三弹同享加伤，发火结束后只保留齐射', () => {
    for (const ids of [[split, rage], [rage, split]]) {
        const { b } = start(ids);
        const pad = b.road.pads[0];
        b.base.towers.forEach((t, i) => { t.kind = i === 0 ? 'ARROW' : null; t.level = 1; });
        let closest = 0, distance = Infinity;
        for (let x = 0; x < b.road.length; x++) {
            const p = b.road.pointAt(x), d = Math.hypot(p.x - pad.x, p.y - pad.y);
            if (d < distance) { closest = x; distance = d; }
        }
        const enemies = [0, 1, 2].map(i => target(b, closest + i));
        b.bell(ids[0]); b.useBattleItem(); b.bell(ids[1]);
        tacticClock(b, 'ATTACK_DAMAGE').bellTicks = 1;
        b.charge[0] = 1; b.step();
        const boosted = enemies.map(e => e.maxHp - e.hp);
        assert.equal(b.feedback.filter(e => e.type === 'shot' && e.shot.empowered).length, 3);
        b.charge[0] = 1; b.step();
        assert.equal(b.feedback.filter(e => e.type === 'shot' && !e.shot.empowered).length, 3);
        enemies.forEach((e, i) => {
            const regular = e.maxHp - e.hp - boosted[i];
            assert.ok(regular > 0 && boosted[i] > regular);
        });
    }
});
