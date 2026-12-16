const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const build = process.env.DAIDAI_TEST_BUILD;
const { GameSession } = require(path.join(build, 'game/GameSession.js'));
const { SaveStore } = require(path.join(build, "storage/SaveStore.js"));
const { createGame } = require(path.join(build, 'game/VillageRules.js'));
const { prepareTestOpening, setTestWave } = require(path.join(build, 'game/TestTools.js'));
function village(completed) {
    const state = createGame(13);
    prepareTestOpening(state);
    setTestWave(state, completed + 1);
    const values = new Map();
    let fail = false;
    const port = {
        read: key => values.get(key) ?? null,
        write: (key, value) => {
            if (fail && key.includes('save.')) throw new Error('storage unavailable');
            values.set(key, value);
        },
        remove: key => values.delete(key)
    };
    const save = new SaveStore(port);
    assert.equal(save.inspect().kind, 'new');
    save.prepare(state);
    save.commit();
    const open = (testTools = false) => {
        const game = new GameSession(new SaveStore(port), undefined, testTools);
        game.load();
        assert.equal(game.error, '');
        return game;
    };
    return { open, failWrites: value => { fail = value; } };
}

function battle(game) {
    game.command({ type: 'NIGHT' });
    assert(game.battle, game.error);
    return game.battle;
}

function win(game) {
    const simulation = battle(game);
    simulation.cursor = simulation.base.wave.entries.length;
    // 跳过队列模拟胜利时仍须播完特殊开场，生存局须到达末步。
    for (let i = 0; game.specialIntroLeft && i < 10; i++) game.update(.25);
    assert.equal(game.specialIntroLeft, 0);
    if (simulation.special?.id === 'HOLD') simulation.tick = require(path.join(process.env.DAIDAI_TEST_BUILD, 'game/SpecialBattle')).survivalTicks - 1;
    game.update(.1);
    assert.equal(simulation.outcome, 'WIN');
    assert.equal(game.state.population.notice.day, game.state.completed);
    game.dismissLabor(game.state.completed);
    assert.equal(game.state.phase, 'DAY', game.error);
}

const { BarbecueRound, Skewer, BBQ_TIMING } = require(path.join(build,'game/Barbecue.js'));
const { heroCardPool } = require(path.join(build,'game/HeroCollection.js'));
const { ERNAN } = require(path.join(build,'config/ErnanHeroConfig.js'));

function perfect() {
    const r = new BarbecueRound(() => 0);
    while (!r.finished) {
        r.input(r.food === Skewer.Worm ? 1 : 0);
        r.advance(8);
    }
    assert.equal(r.score, 15);
    return r;
}

test('十波才有邀请，跳过清除，旧存档不追溯', () => {
    const { open } = village(8);
    const game = open();
    win(game);
    assert.equal(game.state.bbq, undefined);
    win(game);
    assert.deepEqual(open().state.bbq,{retry:false});
    game.resolveBarbecue(game.state.bbq,null);
    assert.equal(open().state.bbq,undefined);
    assert.equal(open().state.heroCards.cards[ERNAN.actorId],undefined);
    assert.equal(village(20).open().state.bbq,undefined);
});

test('第十波奖励不改常规卡池，保存失败后只入账一次', () => {
    const { open, failWrites } = village(9);
    const g = open();
    win(g);
    const observed = g.state.bbq, r = perfect();
    assert.ok(!heroCardPool(10).some(hero => hero.actorId === ERNAN.actorId));
    assert.ok(heroCardPool(20).some(hero => hero.actorId === ERNAN.actorId));
    g.resolveBarbecue(observed,new BarbecueRound());
    assert.equal(g.state.bbq,observed);
    failWrites(true);
    g.resolveBarbecue(observed,r);
    assert.ok(g.saves.pending);
    g.resolveBarbecue(observed,r);
    failWrites(false);
    g.retry();
    g.resolveBarbecue(observed,r);
    assert.equal(open().state.heroCards.cards[ERNAN.actorId],1);
    assert.equal(open().state.bbq,undefined);
});

test('第二十波首次失败留重试，读档再失败不再邀请', () => {
    const { open } = village(19);
    let g = open();
    win(g);
    for (let i = 0; i < 2; i++) {
        assert.deepEqual(g.state.bbq,{retry:!!i});
        const r = new BarbecueRound();
        r.advance(15 * BBQ_TIMING.fps);
        assert.equal(r.finished, false);
        assert.equal(r.remaining, 15 * BBQ_TIMING.fps);
        r.advance(15 * BBQ_TIMING.fps);
        assert.ok(r.finished && !r.won);
        g.resolveBarbecue(g.state.bbq,r);
        g = open();
    }
    assert.equal(g.state.bbq,undefined);
    assert.equal(g.state.heroCards.cards[ERNAN.actorId],undefined);
});

test('首次虫串停表示范，重复输入无效，错误吃串不加分', () => {
    const r = new BarbecueRound(() => .7);
    for(let i=0;i<3;i++){ r.input(0); r.input(1); r.advance(8); }
    assert.equal(r.score,3);
    r.advance(120);
    assert.equal(r.remaining, 30 * BBQ_TIMING.fps - 3 * BBQ_TIMING.bite);
    r.input(0);
    r.advance(27);
    assert.equal(r.index,3);
    r.advance(1);
    assert.equal(r.score,3);
    assert.equal(r.index,4);
    r.input(-1);
    r.advance(7);
    assert.equal(r.index,5);
    assert.equal(r.score,3);
});

test('截止前按下的金串仍算三分，过时不能抢分', () => {
    const r = new BarbecueRound(() => .99);
    for(let i=0;i<7;i++){ r.input(i===3 ? -1 : 0); r.advance(8); }
    assert.equal(r.score,12);
    r.advance(r.remaining-1);
    r.input(0); r.advance(8);
    assert.ok(r.finished && r.won);
    const late=new BarbecueRound();
    late.advance(30 * BBQ_TIMING.fps);
    late.input(0); late.advance(8);
    assert.equal(late.score,0);
});

test('极端坏串序列仍可获胜，最多两串相连', () => {
    for (const roll of [.61,.78,.87,.96]) {
        const r = new BarbecueRound(() => roll);
        let run=0, good=0;
        for(const kind of r.foods.slice(0,25)) {
            if(kind===Skewer.Plain) { run=0; good++; }
            else run++;
            assert.ok(run<=2);
        }
        assert.ok(good>=15);
    }
});
