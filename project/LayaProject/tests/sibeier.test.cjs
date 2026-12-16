const assert = require("node:assert/strict");
const { test } = require("node:test");
const read = file => require(process.env.DAIDAI_TEST_BUILD + "/" + file);
const { SIBEIER: S } = read("config/SibeierHeroConfig");
const { HERO, SONGLEI } = read("config/HeroConfig");
const { ZHOUBO } = read("config/ZhouboHeroConfig");
const { CAODAZHUANG } = read("config/CaodazhuangHeroConfig");
const { HERO_CARD_ROSTER } = read("config/HeroCardConfig");
const { RULE, NIGHT_PACE } = read("config/RuleConfig");
const { BATTLE_LOOT, BATTLE_LOOT_V4 } = read("config/BattleLootConfig");
const { BattleLoot } = read("game/BattleLoot");
const { GameSession } = read("game/GameSession");
const { BattleSimulation } = read("game/BattleSimulation");
const { SaveStore } = read("storage/SaveStore");
const { validateState } = read("storage/StateValidation");
const { applyCommand, createGame } = read("game/VillageRules");
const { grantTestHero, prepareTestOpening, setTestWave } = read("game/TestTools");
const { heroCardPool, awardHeroCards, spendHeroCards } = read("game/HeroCollection");
const { heroAttackAt } = read("game/HeroTeam");
const ticks = s => Math.round(s * NIGHT_PACE.normal / RULE.step);
const father = S.actorId, friend = SONGLEI.actorId;
function night(team, seed = 42, stars = 1) {
    const s = createGame(seed);
    setTestWave(s, 34);
    prepareTestOpening(s, father);
    for (const id of team) grantTestHero(s, id);
    s.selectedHeroes = [father, ...team];
    s.heroCards.living[father].stars = stars;
    applyCommand(s, { type: "NIGHT" });
    validateState(s);
    return s;
}
function stepTo(b, seconds) {
    const c = b.sibeier;
    while (!b.outcome && b.tick < 2500 && (c.enteredAt === undefined || b.tick <= c.enteredAt + ticks(seconds))) b.step();
    assert.equal(b.tick - 1, c.enteredAt + ticks(seconds));
}
test("四辈儿在24胜进入常规池，四张合成，旧夜名单和施法快照隔离", () => {
    assert(!heroCardPool(23).some(h => h.actorId === father));
    assert(heroCardPool(24).some(h => h.actorId === father));
    const s = createGame(4);
    setTestWave(s, 25);
    prepareTestOpening(s);
    awardHeroCards(s.heroCards, father, 3);
    assert.throws(() => spendHeroCards(s, father, 0, 0), /不足/);
    awardHeroCards(s.heroCards, father, 1);
    spendHeroCards(s, father, 0, 0);
    assert.equal(s.heroCards.cards[father], 0);
    assert.equal(new BattleLoot(s, BATTLE_LOOT_V4).heroes.some(h => h.actorId === father), false);
    assert(new BattleLoot(s, BATTLE_LOOT.rule).heroes.some(h => h.actorId === father));
    const n = night([friend]);
    assert.equal(n.night.heroAttack[father], 100);
    delete n.night.sibeierPrayer;
    assert.throws(() => validateState(n), /四辈儿/);
    assert.throws(() => new BattleSimulation(n), /四辈儿/);
});

test("单独上阵只巡走，独立试战借宋磊，暂停与退出不影响原村庄", () => {
    const solo = new BattleSimulation(night([]), undefined, true);
    const stops = new Set();
    for (let i = 0; i < ticks(18); i++) {
        solo.step();
        assert(!solo.sibeier.cast && !solo.sibeier.copy && !solo.sibeier.blessing);
        assert.equal(solo.sibeier.damage, 0);
        if (solo.sibeier.motion === "idle") stops.add(solo.sibeier.position.y);
    }
    assert(stops.size > 1);
    const values = new Map(), port = { read: k => values.get(k) ?? null, write: (k, v) => values.set(k, v), remove: k => values.delete(k) };
    const game = new GameSession(new SaveStore(port), () => "2026-12-16", true);
    game.load(); game.newVillage(); game.runTestAction({ type: "wave", wave: 34 });
    const before = new Map(values);
    game.runTestAction({ type: "hero", hero: father });
    assert.deepEqual(game.state.selectedHeroes, [father, friend]);
    assert(game.state.towers.every(t => !t.kind));
    game.command({ type: "NIGHT" });
    const b = game.battle;
    assert(b.testGateInvulnerable);
    stepTo(b, 11);
    game.pause("CHOICE");
    const tick = b.tick;
    game.update(1);
    assert.equal(b.tick, tick);
    assert(b.sibeier.blessing && b.sibeier.copy);
    game.runTestAction({ type: "return" });
    assert(!game.heroTrialActive);
    assert.deepEqual(values, before);
    assert.deepEqual(game.state.selectedHeroes, []);
});

test("按入场步而非开战步计时，祈祷4秒，复制12秒，起手间隔8秒和15秒", () => {
    const b = new BattleSimulation(night([friend]), undefined, true), c = b.sibeier;
    const times = [], durations = [], counts = { prayer: 0, copy: 0 };
    for (let i = 0; i < ticks(25); i++) {
        b.step();
        if (c.enteredAt === undefined) continue;
        const t = i - c.enteredAt;
        if (c.cast?.start === i) {
            times.push([c.cast.action, t]);
            durations.push([c.cast.release - i, c.cast.end - i]);
        }
        const p = c.blessing, active = c.copy && i < c.copy.until;
        if (p) {
            counts.prayer++;
            assert.equal(p.id, friend);
            assert.equal(p.until - p.from, ticks(4));
        }
        const boost = b.songLei.teamBoost.at(i);
        assert.equal(boost.damage, p ? 6 : 1);
        assert.equal(boost.attackSpeed, p ? 4 : 1);
        assert.equal(b.songLei.fieldMoveScale, p ? 2 : 1);
        if (active) {
            assert.equal(c.copy.id, friend);
            assert.equal(c.copy.until - c.copy.born, ticks(12));
            assert.equal(c.copy.actor.damage, b.songLei.damage);
            assert.equal(c.copy.actor.teamBoost, undefined);
            assert.notEqual(c.copy.actor, b.songLei);
            assert.deepEqual(b.deployedHeroes, [father, friend]);
        }
        if (t >= ticks(6.75) && t < ticks(18.75)) counts.copy += Number(!!active);
        if (t === ticks(18.75)) assert(!active);
    }
    assert.deepEqual(times, [["prayer", ticks(2)], ["copy", ticks(6)], ["prayer", ticks(10)], ["prayer", ticks(18)], ["copy", ticks(21)]]);
    assert.deepEqual(durations.slice(0, 2), [[ticks(.5), ticks(.75)], [ticks(.75), ticks(1)]]);
    assert.deepEqual(counts, { prayer: ticks(12), copy: ticks(12) });
});

test("打断未生效的施法不耗冷却，传回家后步行返场，已生效的祝福和分身不会中断", () => {
    const b = new BattleSimulation(night([friend]), undefined, true), c = b.sibeier;
    stepTo(b, 2.25);
    assert.equal(c.cast.action, "prayer");
    c.release(b.tick, b.scheduler, id => id === father);
    assert(!c.cast && !c.blessing);
    b.step();
    assert.equal(c.cast.start, b.tick - 1);
    stepTo(b, 3);
    assert(c.blessing);
    stepTo(b, 6.5);
    b.scheduler.relocate(father, HERO.restPoint, true);
    b.step();
    assert(!c.cast && !c.copy);
    assert.equal(c.motion, "walk");
    stepTo(b, 11);
    assert(c.blessing && c.copy);
    const twin = c.copy, p = c.blessing;
    b.scheduler.relocate(father, HERO.restPoint, true);
    b.step();
    assert.equal(c.copy, twin);
    assert.equal(c.blessing, p);
});

test("所有可出战职业创建独立普攻实例，不复制召唤、金币或其他技能", () => {
    for (const {actorId: id} of HERO_CARD_ROSTER) {
        if (id === father) continue;
        const b = new BattleSimulation(night([id]), undefined, true);
        let hits = 0, seen = false;
        for (let n = 0; n < ticks(20); n++) {
            b.step();
            const twin = b.sibeier.copy?.actor;
            if (twin) {
                seen = true;
                assert(twin.basicOnly && !twin.teamBoost);
                assert(!twin.copies?.length && !twin.coinChanges?.length && !twin.coinsSpent && !twin.totem);
            }
            for (const e of b.feedback) if (e.type === "sibeierHit") {
                assert(e.hurt.length && !e.coins);
                hits++;
            }
        }
        assert(seen && hits, id);
    }
});

test("队友尚不能复制时不阻塞第二次祈祷，恢复普攻后再复制", () => {
    const b = new BattleSimulation(night([ZHOUBO.actorId]), undefined, true), c = b.sibeier;
    const actor = c.allies.get(ZHOUBO.actorId);
    const original = actor.canCopyBasic;
    actor.canCopyBasic = () => false;
    stepTo(b, 10.5);
    assert(!c.copy);
    assert.equal(c.blessing.from, c.enteredAt + ticks(10.5));
    actor.canCopyBasic = original;
    stepTo(b, 12);
    assert.equal(c.copy.id, ZHOUBO.actorId);
});

test("远程分身在飞行中到期，只结算已出手的攻击", () => {
    const b = new BattleSimulation(night([CAODAZHUANG.actorId]), undefined, true), c = b.sibeier;
    stepTo(b, 6.75);
    const copy = c.copy;
    while (!copy.actor.projectiles.length && b.tick < copy.until) b.step();
    const shot = copy.actor.projectiles[0];
    assert(shot && shot.contact > b.tick);
    const target = b.enemies.find(e => e.seq === shot.seq);
    target.hp = 1000000;
    copy.until = b.tick;
    while (b.tick < shot.contact) {
        b.step();
        assert.equal(c.copy, copy);
        assert.equal(copy.actor.projectiles.length, 1);
        assert.equal(copy.actor.attack, null);
    }
    b.step();
    assert(b.feedback.some(e => e.type === "sibeierHit" && e.hurt[0].seq === shot.seq));
    assert.equal(c.copy, undefined);
    assert.equal(copy.actor.coinsSpent, 0);
});

test("两名候选按独立随机流复演，升星只提高分身倍率，祝福不改变倍率", () => {
    const run = seed => {
        const s = night([friend, HERO.actorId], seed, 2);
        s.night.heroAttack[friend] = heroAttackAt(friend, 3, s.wave.rhythm);
        const b = new BattleSimulation(s, undefined, true);
        stepTo(b, 11);
        const twin = b.sibeier.copy;
        const original = b.meleeHero(twin.id);
        assert.equal(twin.actor.damage, Math.round(original.damage * s.night.heroAttack[father] / 100));
        assert.equal(b.sibeier.blessing.until - b.sibeier.blessing.from, ticks(4));
        return twin.id;
    };
    const samples = [2, 9, 22, 65].map(run);
    assert.deepEqual(samples, [2, 9, 22, 65].map(run));
    assert.equal(new Set(samples).size, 2);
});
