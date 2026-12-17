const { test } = require('node:test');
const assert = require('node:assert/strict');
const load = name => require(require('node:path').join(process.env.DAIDAI_TEST_BUILD, name));
const { GameSession } = load('game/GameSession');
const { SaveStore } = load('storage/SaveStore');
const { validateState } = load('storage/StateValidation');
const { createGame } = load('game/VillageRules');
const { prepareTestOpening, setTestWave } = load('game/TestTools');
const { clinicDay, issueClinicTicket, ClinicRound, createClinicPatient } = load('game/Clinic');
const { CLINIC } = load('config/ClinicConfig');
const date = '2026-12-17', tomorrow = '2026-12-18';

function village(completed = 35, count = 0, special = false) {
    const s = createGame(13);
    prepareTestOpening(s);
    setTestWave(s, completed + 1);
    if (special) {
        const { SPECIAL, SPECIAL_IDS } = load('config/SpecialNightConfig');
        const { specialWave } = load('game/SpecialWave');
        const { waveDifficulty } = load('game/WaveDifficulty');
        Object.assign(s.wave, specialWave(s.day, { id: SPECIAL_IDS[0], seed: 3829, rule: SPECIAL.rule },
            waveDifficulty(s.day, s.wave.rhythm)));
    }
    s.legacy.lastRationDate = date;
    for (let i = 0; i < count; i++) issueClinicTicket(s, date);
    const data = new Map();
    let fail = false;
    const port = {
        read: k => data.get(k) ?? null,
        write(k, value) {
            if (fail && k.includes('save.')) throw Error('interrupted');
            data.set(k, value);
        },
        remove: k => data.delete(k)
    };
    const store = new SaveStore(port);
    store.inspect(); store.prepare(s); store.commit();
    function open() {
        const game = new GameSession(new SaveStore(port), () => date, true);
        game.load();
        assert.equal(game.error, '');
        return game;
    }
    return { open, failWrites(value) { fail = value; } };
}

function start(game) {
    game.command({type:'NIGHT'});
    assert(game.battle, game.error);
    return game.battle;
}

function settle(game, win) {
    const b = start(game);
    b.cursor = b.base.wave.entries.length;
    if (!win) b.gate = 0;
    game.update(.1);
    assert.equal(b.outcome, win ? 'WIN' : 'LOSE');
}

test('clinic unlocks with the first ticket on victory at 35, then repeated losses earn tickets', () => {
    const game = village(34).open();
    settle(game, false);
    assert.equal(game.state.clinic, undefined);
    settle(game, true);
    assert.deepEqual(game.state.clinic, {date, issued:1, remaining:1});
    if (game.state.population.notice) game.dismissLabor(35);
    settle(game, false);
    settle(game, false);
    assert.equal(game.state.completed, 35);
    assert.equal(game.state.clinic.remaining, 3);
});

test('old villages receive no historical tickets and neither restart nor retreat issues one', () => {
    const game = village(46).open();
    game.startClinic();
    assert(!game.state.clinic);
    const battle = start(game);
    game.pause('CHOICE');
    game.abandonNight('RESTART', battle);
    assert.notEqual(game.battle, battle);
    game.pause('CHOICE');
    game.abandonNight('VILLAGE', game.battle);
    assert.equal(game.state.phase,'DAY');
    assert(!game.state.clinic);
});

test('special victories and losses do not issue tickets', () => {
    for (const won of [true,false]) {
        const game = village(38, 1, true).open(), battle = start(game);
        assert(battle.special);
        if (!won) battle.gate = 0;
        battle.outcome = won ? 'WIN' : 'LOSE';
        game.finishBattle(battle, structuredClone(game.state));
        assert.equal(game.state.phase,'DAY', game.error);
        assert.equal(game.state.clinic.remaining, 1);
    }
});

test('temporary boss tests do not issue or consume real tickets', () => {
    const { open } = village(35, 1);
    const game = open(), { TEST_BOSS_TRIALS } = load('game/TestTools');
    game.runTestAction({ type:'boss', kind: TEST_BOSS_TRIALS.find(b => b.wave > 35).kind });
    assert(game.temporaryTestActive);
    game.startClinic();
    settle(game, true);
    assert.equal(game.state.clinic.remaining, 1);
    assert.equal(open().state.clinic.remaining, 1);
});

test('daily issued count caps at ten even after use, midnight retains just the paid patient', () => {
    const { open } = village(35,10);
    const game = open();
    game.startClinic();
    const s = open().state;
    issueClinicTicket(s,date);
    assert.equal(s.clinic.remaining,9);
    assert(s.clinic.patient);
    assert.deepEqual(clinicDay(s,tomorrow), {date:tomorrow,issued:0,remaining:0,patient:s.clinic.patient});
    issueClinicTicket(s,tomorrow);
    assert.equal(s.clinic.remaining,1);
    assert.equal(s.clinic.issued,1);
    assert.deepEqual(s.clinic.patient,game.state.clinic.patient);
    validateState(s);
});

test('broken clinic fields are rejected rather than resetting the daily limit', () => {
    const s = village(35,1).open().state;
    for (const edit of [{date:'2026-02-31'}, {issued:11}, {remaining:2}, {patient:{female:true,illness:'other'}}])
        assert.throws(()=>validateState({...s,clinic:{...s.clinic,...edit}}));
});

function pulse(patient, mark) {
    const r = new ClinicRound(patient);
    r.press();
    const power = mark === 'low' ? 0 : mark === 'hot' ? 1 : r.start + r.pulse.width / 2;
    const auto = r.advance(r.pulse.seconds * Math.pow(power, 1 / r.pulse.exponent));
    assert.equal(auto || r.release(), mark);
    assert.equal(r.release(), undefined);
    r.press();
    assert.equal(r.advance(9), undefined);
    return r;
}

test('independent random villagers, shrinking windows and cancel before discharge', t => {
    for (const roll of [.1,.49,.5,.9]) {
        t.mock.method(Math,'random',()=>roll);
        const p = createClinicPatient();
        assert.equal(p.female,roll < .5);
        const r = new ClinicRound(p);
        r.press(); r.advance(.74); r.cancel();
        assert.equal(r.power,0);
        assert(!r.release() && !r.next);
        assert.equal(p.starts[0],37);
        assert(p.starts[1]<37 && p.starts[2]>37);
        assert(CLINIC.pulses.every((v,i,a)=>!i||v.width<a[i-1].width && v.seconds<a[i-1].seconds));
    }
});

test('all 27 outcomes pay only on the third pulse, stale discharges cannot pay twice', () => {
    const choices = ['low','hit','hot'];
    for (const a of choices) for (const b of choices) for (const c of choices) {
        const { open } = village(35,1);
        const game = open(), coins = game.state.coins;
        game.startClinic();
        const marks = [a,b,c], hits = marks.filter(x=>x==='hit').length;
        const fee = hits===3 ? 12 : hits ? 8 : marks.filter(x=>x==='low').length>=2 ? 5 : 6;
        for(const [i,m] of marks.entries()) {
            const r = pulse(game.state.clinic.patient,m);
            game.dischargeClinic(r); game.dischargeClinic(r);
            assert.equal(game.state.coins,coins+(i===2 ? fee : 0));
            if(i<2)assert.deepEqual(game.state.clinic.patient.shots,marks.slice(0,i+1));
        }
        assert(!game.state.clinic.patient);
        assert.equal(open().state.coins,coins+fee);
    }
});

test('retry a failed debit and every pulse, reload without losing targets or repeating a payment', () => {
    const { open, failWrites } = village();
    const game = open(), battle = start(game);
    battle.gate = 0;
    failWrites(true); game.update(.1);
    assert.equal(game.saves.pending.state.clinic.issued,1);
    failWrites(false); game.retry();
    failWrites(true); game.startClinic(); game.startClinic();
    assert.equal(open().state.clinic.remaining,1);
    const first = game.saves.pending.state.clinic.patient;
    failWrites(false); game.retry();
    const coins = game.state.coins;
    for(let i=0;i<3;i++){
        const g = open(); g.startClinic();
        assert.deepEqual(g.state.clinic.patient.starts,first.starts);
        assert.equal(g.state.clinic.remaining,0);
        const r = pulse(g.state.clinic.patient,'hit');
        failWrites(true); g.dischargeClinic(r);
        const old = open().state;
        assert.equal(old.coins,coins);
        assert.equal(old.clinic.patient.shots.length,i);
        failWrites(false); g.retry(); g.dischargeClinic(r);
    }
    const after = open().state;
    assert.equal(after.clinic.patient,undefined);
    assert.equal(after.coins,coins+12);
});

test('old paid patients continue once, invalid saved targets and shots are rejected', () => {
    for(const illness of CLINIC.lines) {
        const {open}=village(35,1), g=open();
        g.submit({...g.state,clinic:{date,issued:1,remaining:0,patient:{female:true,illness}}});
        const again=open();
        again.dischargeClinic(pulse(again.state.clinic.patient,'hit'));
        const s=open().state;
        assert.equal(s.clinic.remaining,0);
        assert.equal(s.clinic.patient.female,true);
        assert.deepEqual(s.clinic.patient.shots,['hit']);
        for(const bad of [{line:-1},{shots:['hit','hit','low']},{shots:['other']},{starts:[37,50,50]},{starts:[]}])
            assert.throws(()=>validateState({...s,clinic:{...s.clinic,patient:{...s.clinic.patient,...bad}}}));
    }
});

test('ten perfect consultations yield 120 coins and no further ticket', () => {
    const game = village(35,10).open(), before = game.state.coins;
    for(let i=0;i<10;i++) {
        game.startClinic();
        for(let j=0;j<3;j++)game.dischargeClinic(pulse(game.state.clinic.patient,'hit'));
    }
    issueClinicTicket(game.state,date);
    game.startClinic();
    assert.equal(game.state.coins,before+120);
    assert.deepEqual(game.state.clinic,{date,issued:10,remaining:0});
});
