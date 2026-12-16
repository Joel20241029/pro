const { test } = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const compiled = process.env.DAIDAI_TEST_BUILD;
if (!compiled) throw new Error('Set DAIDAI_TEST_BUILD to the compiled project under Downloads');
const { RULE, TOWERS, PADS } = require(path.join(compiled, 'game/GameConfig.js'));
const { NIGHT_PACE } = require(path.join(compiled, 'config/RuleConfig.js'));
const { FIXED_NIGHT, TOWER_BUILD_COINS } = require(path.join(compiled, 'config/DefenseConfig.js'));
const { TACTIC_SLOTS, tacticCooldownTicks, tacticDefinition } = require(path.join(compiled, 'config/TacticConfig.js'));
const { createGame, applyCommand, birthUnavailableReason } = require(path.join(compiled, 'game/VillageRules.js'));
const { BattleSimulation, pointAt, PATH_LENGTH } = require(path.join(compiled, 'game/BattleSimulation.js'));
const { GameSession } = require(path.join(compiled, 'game/GameSession.js'));
const { revealHeroEffects } = require(path.join(compiled, 'game/HeroCollection.js'));
const { SaveStore, canonical } = require(path.join(compiled, 'storage/SaveStore.js'));
const { upgradeCost, upgradeUnavailableReason } = require(path.join(compiled, 'game/Growth.js'));
const { learnPatrol } = require('./helpers/patrol-skills.cjs');

function session() {
    const values = new Map(), store = new SaveStore({ read: k => values.get(k) ?? null, write: (k, v) => values.set(k, v) });
    const game = new GameSession(store); game.load(); game.newVillage();
    return { game, values };
}

test('old defense recaps use current wording while leaving the saved summary intact', () => {
    const { displayVillageSummary, splitCoinRecap } = require(path.join(compiled, 'view/ViewText.js'));
    const state = createGame(7);
    const saved = '守夜成功！智卓还剩 3 夜寿命。宋磊还剩 4 年寿命。明波当铺结算，获得 12 尔币，扣除 3 尔币。';
    state.summary = saved;
    assert.deepEqual(splitCoinRecap(displayVillageSummary(state)), {
        text: '守村成功！智卓还剩 3 天寿命。宋磊还剩 4 天寿命。明波当铺结算。', amounts: ['获得 12', '扣除 3']
    });
    assert.equal(state.summary, saved);
    state.summary = '守住 12 夜，传承至第 2 代。';
    assert.equal(displayVillageSummary(state), '守住 12 波，传承至第 2 代。');
});
// Keep a real simulation alive past the duration without relying on a particular generated wave.
function longBattle(s = createGame(7)) {
    applyCommand(s, { type: 'NIGHT' });
    delete s.night.activeHero;
    s.wave.entries = [{ tick: RULE.bellTicks * 10, kind: 'enemy_raider' }];
    return new BattleSimulation(s);
}

test('bell lasts 360 steps and the cooldown boundary permits repeat casts', () => {
    const b = longBattle(); assert.equal(RULE.bellTicks * RULE.step, 18); b.bell();
    for (let i = 0; i < RULE.bellTicks - 1; i++) b.step();
    assert.equal(b.bellTicks, 1); b.bell(); assert.equal(b.bellTicks, 1);
    b.step(); assert.equal(b.bellTicks, 0); b.bell(); assert.equal(b.bellTicks, 0);
    assert.equal(b.usesLeftFor(b.tactic), null);
    while (b.tick < tacticCooldownTicks(b.tactic) - 1) b.step();
    b.bell(); assert.equal(b.canCastTactic, false); assert.equal(b.tacticCooldownTicks, 1);
    b.step(); assert.equal(b.canCastTactic, true); b.bell();
    assert.equal(b.bellTicks, RULE.bellTicks); assert.equal(b.usesLeftFor(b.tactic), null);
    while (b.tacticCooldownTicks) b.step();
    assert(b.bell()); assert.equal(b.bellTicks, RULE.bellTicks);
    const next = new BattleSimulation(b.base);
    assert.equal(next.usesLeftFor(next.tactic), null); assert.equal(next.bellTicks + next.tacticCooldownTicks, 0);
});

test('18 combat seconds take exactly six real seconds for any saved speed', () => {
    for (const savedSpeed of [RULE.legacySlowSpeed, RULE.battleSpeed]) {
        const { game } = session(); game.command({ type: 'NIGHT' });
        game.state.settings.speed = savedSpeed;
        const b = game.battle; b.base.wave.entries = [{ tick: RULE.bellTicks * 10, kind: 'enemy_raider' }]; game.bell();
        const frames = RULE.bellTicks / RULE.battleSpeed;
        for (let i = 0; i < frames - 1; i++) game.update(RULE.step);
        assert.equal(b.bellTicks, RULE.battleSpeed); game.update(RULE.step);
        assert.equal(b.bellTicks, 0); assert.equal(b.tick, RULE.bellTicks); assert.equal(frames * RULE.step, 6);
    }
});

test('new nights use their saved pace; legacy device speeds remain valid and pauses survive a settings change', () => {
    const { game, values } = session();
    const { validateState } = require(path.join(compiled, 'storage/StateValidation.js'));
    assert.equal(game.state.settings.speed, RULE.battleSpeed);
    const legacy = JSON.parse(JSON.stringify(game.state)); legacy.settings.speed = RULE.legacySlowSpeed;
    validateState(legacy);
    legacy.settings.speed = 1; assert.throws(() => validateState(legacy));
    game.command({ type: 'NIGHT' }); const battle = game.battle;
    game.pause('USER'); game.command({ type: 'MUSIC', enabled: false }); game.update(1);
    assert.equal(game.battle, battle); assert.equal(battle.tick, 0);
    const reloaded = new GameSession(new SaveStore({ read: k => values.get(k) ?? null, write: (k, v) => values.set(k, v) }));
    reloaded.load(); assert.deepEqual(reloaded.state.settings, { speed: RULE.battleSpeed, music: false });
    assert.equal(reloaded.battle.normalPace, NIGHT_PACE.normal);
    game.resume('USER'); game.update(.25); assert.equal(battle.tick, 12);
    game.update(.25); assert.equal(battle.tick, 24);
});

test('every pause freezes bell and attacks; tower swaps retain current charge and duration', () => {
    const { game } = session(); game.command({ type: 'NIGHT' }); game.bell(); game.update(.1);
    const b = game.battle, tick = b.tick, remaining = b.bellTicks;
    for (const reason of ['USER', 'CHOICE', 'BACKGROUND', 'WAIT_RESUME', 'SAVE_PENDING', 'DISABLED']) {
        game.pause(reason); game.update(20); game.bell(); assert.equal(b.tick, tick); assert.equal(b.bellTicks, remaining); game.resume(reason);
    }
    game.pause('CHOICE'); const charge = b.charge.slice();
    assert(game.reassign(0, b.operators[1])); assert.deepEqual(b.charge, charge); assert.equal(b.bellTicks, remaining);
    game.resume('CHOICE'); game.update(RULE.step); assert.equal(b.bellTicks, remaining - RULE.battleSpeed);
});

test('bell increases actual fire rate by 50%, damage stays unchanged', () => {
    const results = [];
    for (const bell of [false, true]) {
        const s = createGame(7);
        const { WAVE_RHYTHM } = require(path.join(compiled, 'config/DefenseConfig.js'));
        const { generateWave } = require(path.join(compiled, 'game/WaveGenerator.js'));
        s.wave = generateWave(s, WAVE_RHYTHM.fixed);
        const b = longBattle(s); b.base.towers.slice(1).forEach(t => t.operator = null);
        const op = b.base.people.find(p => p.id === b.operators[0]); op.traits = ['trait_crafty']; op.quality = "COMMON";
        let progress = 0, distance = Infinity;
        for (let at = 0; at < PATH_LENGTH; at++) {
            const p = pointAt(at), d = Math.hypot(p.x - PADS[0].x, p.y - PADS[0].y);
            if (d < distance) { distance = d; progress = at; }
        }
        assert(distance < TOWERS.ARROW.range);
        const enemy = { seq: 1, kind: 'enemy_raider', progress, hp: 100000, speed: 0, slow: 0, slowTicks: 0, walkDistance: 0, born: 0, summoned: 0 };
        b.enemies = [enemy]; b.charge[0] = 0; if (bell) b.bell(); let shots = 0;
        for (let i = 0; i < RULE.bellTicks; i++) { const tick = b.tick; b.step(); shots += b.shots.filter(s => s.tick === tick).length; }
        const speed = (bell ? 1.5 : 1);
        assert.equal(shots, Math.floor(RULE.bellTicks * RULE.step * speed * FIXED_NIGHT.towerFireRate / TOWERS.ARROW.interval));
        assert.equal(100000 - enemy.hp, shots * TOWERS.ARROW.damage); results.push(shots);
    }
    assert(results[1] > results[0]);
});

test('full population gives a feasible remedy; preview and execution share the same rejection', () => {
    const s = createGame(4); s.houses = 100;
    while (s.people.length < RULE.populationCap) s.people.push({ ...s.people[4], id: `test:${s.people.length}` });
    const before = canonical(s), reason = `人口已满 ${RULE.populationCap} 人，需等空出名额`;
    assert.equal(birthUnavailableReason(s, s.families[0].id), reason);
    assert.throws(() => applyCommand(s, { type: 'BIRTH', family: s.families[0].id, carer: s.people[0].id }), { message: reason });
    assert.equal(canonical(s), before);
});

test('upgrade preview, transaction and display use the same coin requirement', () => {
    const s = createGame(3), cost = upgradeCost('FACTORY', s.factory.level);
    s.coins = cost.coins - 1;
    assert.equal(upgradeUnavailableReason(s, cost), '还缺 1 尔币');
    const before = canonical(s);
    assert.throws(() => applyCommand(s, { type: 'BUILD', kind: 'FACTORY' }), { message: upgradeUnavailableReason(s, cost) });
    assert.equal(canonical(s), before);
    s.coins = cost.coins;
    assert.equal(upgradeUnavailableReason(s, cost), null);
    applyCommand(s, { type: 'BUILD', kind: 'FACTORY' });
    assert.equal(s.factory.level, 2); assert.equal(s.coins, 0);
});

// Display-list test doubles verify interaction and scroll bounds, not native font measurements.
class Sprite {
    constructor() { this.visible = true; this.name = ''; this.children = []; this.handlers = {}; this.graphics = { drawRect() {}, drawCircle() {}, drawCurves() {}, drawEllipse() {}, drawLine() {}, drawLines() {}, drawPath() {}, drawRoundRect() {}, drawPoly() {}, clear() {} }; }
    pos(x, y) { this.x = x; this.y = y; return this; }
    size(w, h) { this.width = w; this.height = h; return this; }
    scale(x,y) { this.scaleX=x; this.scaleY=y; return this; }
    pivot(x,y) { this.pivotX=x; this.pivotY=y; return this; }
    addChild(n) { this.children.push(n); n.parent = this; return n; }
    destroyChildren() { this.children.length = 0; }
    destroy() { this.destroyChildren();this.destroyed=true;if(this.parent)this.parent.children.splice(this.parent.children.indexOf(this),1);this.parent=null;this.handlers={}; }
    getChildAt(i) { return this.children[i]; }
    get numChildren() { return this.children.length; }
    getChildByName(name) { return this.children.find(n => n.name === name); }
    on(event, caller, fn) { this.handlers[event] = (...args) => fn.apply(caller, args); }
    event(event, data) { this.handlers[event]?.(data); }
    off() {}
}
const Tween = { killAll() {}, create(target) {
    return { duration() { return this; }, to(key, value) { target[key] = value; return this; }, ease() { return this; } };
} };
global.Laya = { Sprite, Point: class { setTo(x,y) { Object.assign(this,{x,y}); return this; } }, Tween, Ease: { elasticOut: () => 1 }, ColorFilter: class { gray() { return this; } }, Text: { SHRINK: 'shrink' }, Rectangle: class {}, OpenDataContextView: class {}, Texture2D: class {}, Event: { CLICK: 'click', MOUSE_DOWN: 'down', MOUSE_UP: 'up', MOUSE_OUT: 'out', UNDISPLAY: 'undisplay' } };
const { GamePanels } = require(path.join(compiled, 'view/GamePanels.js'));
const { GameHud } = require(path.join(compiled, 'view/GameHud.js'));

test('night status names the equipped effect rather than calling every tactic attack speed', () => {
    const { game } = session();
    const hud = Object.create(GameHud.prototype); hud.game = game; hud.nightStatus = { text: '' };
    for (const [effect, name, label] of [['ATTACK_SPEED','全塔加班','攻速'],['ATTACK_DAMAGE','塔塔发火','伤害']]) {
        game.battle = { outcome: null, bellTicks: 300, tactic: { effect, name, multiplier: 1.5 } };
        hud.update(); assert.equal(hud.nightStatus.text, `${name} · ${label} +50% · 还剩 7秒`);
    }
});
const { UiWidgets } = require(path.join(compiled, 'view/UiWidgets.js'));
const { GUIDE_CHAPTERS } = require(path.join(compiled, 'view/GameGuide.js'));
function panelView(game, overlay = new Sprite()) {
    const art = { panel() {}, get: id => id, contentBounds: () => ({rect:{w:64,h:64},sourceSize:{w:64,h:64},trimOffset:{x:0,y:0}}) }, view = new GamePanels(game, art, {}, null, overlay, { safeTop:40, safeBottom:1230 }, () => {
        if (view.current) view.draw(game.state, view.current);
    }, { ready: () => true });
    const ui = new UiWidgets(art, () => view.clickSounds++);
    Object.assign(view, { resources: { ready: () => true }, ui, clickSounds: 0, modal(title, subtitle, close, size = { width: 668, height: 860 }, help) {
        this.help = help;
        this.box = new Sprite().size(size.width, size.height);
        return this.box;
    } });
    ui.label = (parent, text, x, y, w, font, color, bold, h) => {
        const node = new Sprite().pos(x, y).size(w, h); node.text = text; node.fontSize = font; node.textHeight = 200; node.textWidth = text.replace(/<[^>]*>/g, '').length * (font || 28); parent.addChild(node); return node;
    };
    return view;
}
function imageNode(parent, id, x, y, width, height = width) {
    const node = new Sprite().pos(x, y).size(width, height); node.name = id;
    node.pivot = (x,y) => { node.pivotX=x; node.pivotY=y; return node; };
    node.scale = (x,y) => { node.scaleX=x; node.scaleY=y; return node; };
    parent.addChild(node); return node;
}


function assertCellBadge(card, name) {
    const { size, right, top } = require(path.join(compiled, 'view/UiTheme')).UI.cellActionDot;
    const badge = card.getChildByName(name);
    const descendants = node => [node, ...node.children.flatMap(descendants)];
    assert(badge, name);
    assert.deepEqual([badge.x, badge.y, badge.width], [card.width - right - size, top, size]);
    assert.equal(descendants(card).filter(node => node.name === name).length, 1);
}

test('training leaves construction, confirms once and returns to preparation', () => {
    const { game } = session(), view = panelView(game);
    const nodes = node => [node, ...node.children.flatMap(nodes)];
    const find = name => nodes(view.box).find(n => n.name === name);
    view.ui.image = imageNode;
    game.changed = () => view.refresh();
    const state = learnPatrol(game.state);
    state.coins = 0;
    const build = { type: 'build', scroll: 14 };
    view.open(build);
    const before = canonical(state);
    assert(!find('PatrolConstructionCard'));
    assert(!view.current.rowOrder.includes('PATROL'));
    view.resources = { ready:()=>true, states:{night:{phase:'READY'}}, ensure:()=>{} };
    const preparation = { type: 'start', scroll: 14 };
    const house = { type: 'patrol', back: preparation };
    view.open(house);
    assert.equal(canonical(game.state), before);
    assert(!find('button:升级').mouseEnabled);
    state.coins = 100;
    view.refresh();
    assert(find('PatrolUpgradeActionHint'));
    find('button:升级').event('click');
    assert.equal(view.current.type, 'spendConfirm');
    assert.equal(game.state.patrol.level, 1);
    const confirm = find('button:确认升级');
    confirm.event('click');
    confirm.event('click');
    assert.equal(view.current, house);
    assert.equal(game.state.patrol.level, 2);
    assert.equal(game.state.coins, 100 - upgradeCost('PATROL', 1).coins);
    find('PatrolDetailBack').event('click');
    assert.equal(view.current, preparation);
});

test('spin training fits a short screen with live bonuses and stars in place', () => {
    const { game } = session(), view = panelView(game);
    learnPatrol(game.state);
    view.ui.image = imageNode;
    game.changed = () => view.refresh();
    game.state.patrol.rationReady = game.state.patrol.radiusReady = true;
    game.state.patrol.skillCards.skills.spin.cards = 10;
    view.layout.safeBottom = view.layout.safeTop + 558;
    const house = { type: 'patrol' };
    view.open(house);
    const nodes = n => [n, ...n.children.flatMap(nodes)];
    const find = name => nodes(view.box).find(n => n.name === name);
    const copy = () => nodes(view.box).map(n => n.text).filter(Boolean).join(' ');
    assert(view.box.height < 558);
    const body = find('PatrolHomeShopLink').parent;
    assert(body.y + body.height * body.scaleY <= view.box.height);
    assert.match(copy(), /淡紫儿飞速旋转/);
    assert.match(copy(), /砸地伤害.*就绪间隔.*砸地半径/);
    assert.doesNotMatch(copy(), /连发|弹仓|射速|补弹/);
    assert(!find('PatrolSkillEquip:spin') && !find('PatrolMode:rapid'));
    assert(find('PatrolSkillActionHint'));
    const { coins } = game.state, initial = game.state.patrol.skillCards.skills.spin.stars;
    find('PatrolSkillUpgrade:spin').event('click');
    assert.equal(view.current, house);
    assert.equal(game.state.patrol.skillCards.skills.spin.stars, initial + 1);
    assert.equal(game.state.coins, coins);
    assert.match(copy(), /下一场伤害和范围加成已计入/);
    view.layout.safeBottom = view.layout.safeTop + 760;
    find('PatrolHomeShopLink').event('click');
    assert.equal(view.current.shopCatalog.page, 'patrol');
    const catalog = find('CardCatalogList'), rows = catalog.content.children;
    assert.equal(rows.length, 1);
    assert(rows[0].x + rows[0].width <= catalog.clipRoot.width);
    assert.equal(view.current.back, house);
    view.close();
    game.command({ type: 'NIGHT' });
    view.open(house);
    assert.match(copy(), /本场伤害和范围加成已计入/);
    assert(!find('PatrolSkillEquip:spin'));
    assert(!find('PatrolSkillUpgrade:spin'));
    assert(!find('button:升级'));
});

test('night controls retain independent pause reasons and combat actions on the single-speed footer', () => {
    const { game } = session(), view = panelView(game); view.ui.image = imageNode;
    const layout = {mapTop:280,footerTop:980,gateY:680,height:1280,safeTop:0,dateY:42,resourcesY:124};
    const anchors = {towerAnchor:i=>PADS[i],gateAnchor:()=>({x:360,y:680})};
    let hud;
    const draw = () => { hud.clear(); hud.draw(game.state,layout,{pads:PADS},anchors); hud.update(); };
    hud = new GameHud(game, view.art, view.ui, view, draw); game.changed = draw;
    draw(); assert(hud.node.getChildByName('button:家庭'));
    game.command({type:'NIGHT'});
    game.battle.base.wave.entries = [{tick:RULE.bellTicks*10,kind:'enemy_raider'}];
    const controls = () => hud.node.getChildByName('NightControls');
    const button = name => controls().getChildByName('button:'+name);
    const heartFace = () => button('全塔加班').getChildByName('buttonFace');
    assert.deepEqual(controls().children.filter(n => n.name.startsWith('button:')).map(n => n.name), ['button:退出','button:暂停','button:全塔加班']);
    for(const name of ['村民','家庭','建设','英雄']) assert.equal(hud.node.getChildByName('button:'+name),undefined);
    assert.equal(heartFace().getChildByName('HeartState').text, '就绪');
    button('全塔加班').event('click'); assert.equal(game.battle.usesLeftFor(game.battle.tactic), null);
    assert.equal(heartFace().getChildByName('HeartState').text,'生效 6秒');
    assert.equal(button('全塔加班').mouseEnabled,false);
    button('暂停').event('click'); assert(game.pauses.has('USER'));
    const remaining = game.battle.bellTicks; game.update(1); hud.update();
    assert.equal(game.battle.bellTicks,remaining);
    assert.equal(heartFace().getChildByName('buttonSkin').filters,undefined);
    assert.match(controls().getChildByName('NightStatus').text, /^已暂停 · 场上/);
    game.pause('CHOICE'); button('继续').event('click');
    assert(!game.pauses.has('USER')); assert(game.pauses.has('CHOICE'));
    game.resume('CHOICE'); draw();
    while (game.battle.bellTicks) game.update(RULE.step);
    hud.update(); assert.equal(heartFace().getChildByName('HeartState').text, '冷却 10秒');
    assert.equal(button('全塔加班').mouseEnabled,false); assert.equal(heartFace().getChildByName('buttonSkin').filters.length,1);
    while (game.battle.tacticCooldownTicks) game.update(RULE.step);
    hud.update(); assert.equal(heartFace().getChildByName('HeartState').text, '就绪');
    button('全塔加班').event('click'); assert.equal(game.battle.usesLeftFor(game.battle.tactic), null);
    while (game.battle.bellTicks) game.update(RULE.step);
    hud.update(); assert.equal(heartFace().getChildByName('HeartState').text, '冷却 10秒');
    game.newVillage(); assert.equal(hud.node.getChildByName('NightControls'),undefined);
    for(const name of ['村民','家庭','建设','英雄']) assert(hud.node.getChildByName('button:'+name));
});

test('night footer centers one to three equipped skills between separate exit and pause touch targets', () => {
    const { NightControls } = require(path.join(compiled, 'view/NightControls.js'));
    const { DEFAULT_TACTIC, SHIELD_TACTIC, RAGE_TACTIC } = require(path.join(compiled, 'config/TacticConfig.js'));
    const ids = [DEFAULT_TACTIC, SHIELD_TACTIC, RAGE_TACTIC];
    for (const count of [1, 2, 3]) {
        const { game } = session(), view = panelView(game);
        learnPatrol(game.state);
        view.ui.image = imageNode;
        game.state.tactics = { learned: ids.slice(0, count), equipped: DEFAULT_TACTIC, extraSlots: ids.slice(1, count) };
        game.command({ type: 'NIGHT' });
        const controls = new NightControls(game, view.ui, view, () => {}), root = controls.node;
        const pause = root.getChildByName('button:暂停');
        const exit = root.getChildByName('button:退出');
        for (const control of [exit, pause])
            assert(control.width * 320 / root.width >= 44 && control.height * 320 / root.width >= 44);
        const buttons = root.children.filter(n => n.name.startsWith('button:') && n !== pause && n !== exit);
        assert.equal(buttons.length, count);
        assert.equal(buttons[0].x, root.width - buttons.at(-1).x - buttons.at(-1).width);
        for (const [index, button] of buttons.entries()) {
            assert.equal(button.width, button.height);
            assert(button.y + button.height < root.height && button.x + button.width < pause.x);
            assert(exit.x + exit.width < button.x);
            if (index) assert(buttons[index-1].x + buttons[index-1].width < button.x);
        }
        assert(!root.getChildByName('NightStatus').text.includes('战技剩余'));
        while (!game.patrolDragReady && game.battle.tick < 500) game.update(RULE.step);
        assert(game.patrolDragReady);
        game.setPatrolAiming(true); controls.update();
        assert.match(root.getChildByName('NightStatus').text, /^瞄准中 · /);
        game.setPatrolAiming(false); controls.update();
        assert.match(root.getChildByName('NightStatus').text, /^场上 /);
    }
});

test('group chat only announces a successful cast, freezes on pause and restores the wave status', () => {
    const { NightControls } = require(path.join(compiled, 'view/NightControls.js'));
    const { GROUP_CHAT_TACTIC: id } = require(path.join(compiled, 'config/TacticConfig.js'));
    const { game } = session(), view = panelView(game);
    const { prepareTestOpening } = require(path.join(compiled, 'game/TestTools.js'));
    prepareTestOpening(game.state);
    view.ui.image = imageNode;
    game.state.tactics.learned.push(id);
    game.state.tactics.equipped = id;
    game.command({type: 'NIGHT'});
    const b = game.battle;
    const controls = new NightControls(game, view.ui, view, () => {});
    const banner = controls.node.getChildByName('GroupChatJoined');
    const status = controls.node.getChildByName('NightStatus');
    const button = controls.node.getChildByName('button:拉个群');
    assert(!button.mouseEnabled && !banner.visible && status.visible);
    assert.equal(button.getChildByName('buttonFace').getChildByName('HeartState').text, '至少2只');
    game.bell(id);
    controls.update();
    assert(!banner.visible);
    for (let i = 0; i < 3; i++) b.spawn('enemy_raider', 140 + i * 80, i + 1, 0);
    controls.update();
    assert(button.mouseEnabled);
    button.event('click');
    controls.update();
    assert(banner.visible && !status.visible);
    assert.equal(controls.groupNotice.text.text, '拉个群 · 3 只入群！');
    b.enemies[1].hp = 0;
    game.update(.1);
    controls.update();
    assert.equal(b.groupSize, 2);
    assert.equal(b.groupJoined, 3);
    assert(banner.scaleX > 1);
    const age = b.groupAge;
    game.pause('USER');
    for (let i = 0; i < 8; i++) game.update(.25);
    controls.update();
    assert.equal(b.groupAge, age);
    assert(banner.visible);
    game.resume('USER');
    for (let i = 0; i < 6; i++) game.update(.25);
    controls.update();
    assert(!banner.visible && status.visible);
    assert(b.bellTicks > 0);
});

test('paused unused heart can become actionable without binding its click twice', () => {
    const { NightControls } = require(path.join(compiled,'view/NightControls.js'));
    const { game }=session(), view=panelView(game); view.ui.image=imageNode;
    game.command({type:'NIGHT'}); game.pause('USER');
    const controls=new NightControls(game,view.ui,view,()=>{});
    const button=controls.node.getChildByName('button:全塔加班'), face=button.getChildByName('buttonFace');
    assert.equal(button.mouseEnabled,false); assert.equal(face.getChildByName('HeartState').text,'暂停中');
    const firstFilter=face.getChildByName('buttonSkin').filters[0];
    assert.notEqual(firstFilter,face.getChildByName('buttonIcon').filters[0]);
    game.resume('USER'); controls.update();
    assert.equal(button.mouseEnabled,true); assert.equal(face.getChildByName('buttonSkin').filters,null);
    game.pause('USER'); controls.update();
    assert.notEqual(firstFilter,face.getChildByName('buttonSkin').filters[0]);
    game.resume('USER'); controls.update();
    button.event('click'); controls.update();
    assert.equal(game.battle.bellTicks,RULE.bellTicks); assert.equal(view.clickSounds,1); assert.equal(button.mouseEnabled,false);
    game.update(RULE.step); const ticks=game.battle.bellTicks;
    button.event('click'); assert.equal(game.battle.bellTicks,ticks);
});

test('empty tower plus keeps its phase, fixed hit bounds and disappears after construction', () => {
    const { game }=session(),view=panelView(game);view.ui.image=imageNode;
    const hud=new GameHud(game,view.art,view.ui,view,()=>{});
    const layout={mapTop:280,footerTop:980,gateY:680,height:1280,safeTop:0,dateY:42,resourcesY:124};
    const anchors={towerAnchor:i=>PADS[i],gateAnchor:()=>({x:360,y:680})};
    hud.draw(game.state,layout,{pads:PADS},anchors);
    const id=game.state.towers.findIndex(t=>!t.kind),hint=hud.node.getChildByName(`BuildTowerHint:${id}`);
    assert(hint);const size=[hint.width,hint.height,hint.x,hint.y];hud.advance(.45);
    assert(hint.scaleX>1);const scale=hint.scaleX;hud.advance(0);assert.equal(hint.scaleX,scale);assert.deepEqual([hint.width,hint.height,hint.x,hint.y],size);
    hud.clear();hud.draw(game.state,layout,{pads:PADS},anchors);hud.advance(0);assert.equal(hud.node.getChildByName(`BuildTowerHint:${id}`).scaleX,scale);
    game.state.towers[id]={kind:'ARROW',level:1,operator:game.state.people[0].id};hud.clear();hud.draw(game.state,layout,{pads:PADS},anchors);hud.advance(.1);
    assert.equal(hud.node.getChildByName(`BuildTowerHint:${id}`),undefined);
});
test('the bottom recap is omitted after a win and still shown after a defeat', () => {
    const { finishNight } = require(path.join(compiled, 'game/VillageRules.js'));
    const layout = { mapTop: 280, footerTop: 980, gateY: 680, height: 1280, safeTop: 0, dateY: 42, resourcesY: 124 };
    const anchors = { towerAnchor: i => PADS[i], gateAnchor: () => ({ x: 360, y: 680 }) };
    for (const outcome of ['WIN', 'LOSE']) {
        const { game } = session(), view = panelView(game);
        view.ui.image = imageNode;
        const hud = new GameHud(game, view.art, view.ui, view, () => {});
        const state = game.state;
        applyCommand(state, { type: 'NIGHT' });
        finishNight(state, outcome === 'WIN' ? state.gate : 0, state.towers.map(tower => tower.operator));
        if (outcome === 'WIN') state.summary += '\n本场捡到 3 件杂物，可到背包的「杂物」页出售。';
        assert.equal(state.phase, outcome === 'WIN' ? 'DAWN' : 'GAME_OVER');
        const lines = [];
        const label = view.ui.label.bind(view.ui);
        view.ui.label = (parent, text, ...args) => {
            lines.push(text);
            return label(parent, text, ...args);
        };
        hud.draw(state, layout, { pads: PADS }, anchors);
        assert.equal(lines.includes(state.summary), outcome === 'LOSE');
        assert(hud.node.getChildByName('button:家庭'));
    }
});
test('action badges follow the pressed button face, sit on its upper-right corner and update after resources change',()=>{
    const {game}=session(),view=panelView(game),hud=new GameHud(game,view.art,view.ui,view,()=>{});
    learnPatrol(game.state);
    view.art.contentBounds=()=>({rect:{w:64,h:64},sourceSize:{w:64,h:64},trimOffset:{x:0,y:0}});view.art.get=()=>({});
    const layout={mapTop:280,footerTop:980,gateY:680,height:1280,safeTop:0,dateY:42,resourcesY:124};
    const anchors={towerAnchor:i=>PADS[i],gateAnchor:()=>({x:360,y:680})};
    game.state.gate=1;
    hud.draw(game.state,layout,{pads:PADS},anchors);
    for(const [name,panel] of [['家庭','families'],['建设','build']]) {
        const button=hud.node.getChildByName('button:'+name),face=button.getChildByName('buttonFace'),badge=face.getChildByName('ActionHint:'+panel);
        assert(badge);assert.equal(badge.mouseEnabled,false);assert.equal(badge.width,24);
        assert.equal(badge.y,1);assert.equal(badge.x+badge.width,button.width-1);
        button.event('down',{touchId:1});assert(face.scaleX>1&&face.scaleY<1);assert.equal(badge.parent,face);button.event('up',{touchId:1});assert.equal(face.scaleY,1);
    }
    const hotspot = i => hud.node.getChildByName(`TowerHotspot:${i}`);
    const empty = game.state.towers.findIndex(t => !t.kind);
    const built = game.state.towers.findIndex(t => t.kind);
    assert.equal(hotspot(empty).getChildByName(`TowerActionHint:${empty}`), undefined);
    assert.equal(hotspot(built).getChildByName(`TowerActionHint:${built}`), undefined);
    assert(hud.node.getChildByName(`BuildTowerHint:${empty}`));
    hotspot(empty).event('click', {});
    assert.deepEqual([view.current.type, view.current.index], ['tower', empty]);
    assert(view.box.getChildByName('button:建造石炮塔').getChildByName('buttonFace').getChildByName('TowerBuildActionHint'));
    const patrol = () => hud.node.getChildByName('button:淡紫儿');
    assert(patrol().getChildByName('buttonFace').getChildByName('PatrolActionDot'));
    assert(!hud.node.getChildByName('PatrolHotspot'));
    const controls = ['button:村民','button:家庭','button:建设','button:淡紫儿','TacticsButton','button:英雄'].map(n => hud.node.getChildByName(n));
    assert.deepEqual(controls.map(node => node.x), [7,97,187,453,543,633]);
    for (const node of controls) assert.equal(node.width, 80);
    assert.equal(hud.featureTarget('TacticsButton', true), controls[4]);
    game.state.coins=0;hud.clear();hud.draw(game.state,layout,{pads:PADS},anchors);
    assert(!patrol().getChildByName('buttonFace').getChildByName('PatrolActionDot'));
    assert.equal(hud.node.getChildByName('button:建设').getChildByName('buttonFace').getChildByName('ActionHint:build'),undefined);
});

test('help topics preserve their directory, selected chapter and scroll position without writes', () => {
    const { game, values } = session(), view = panelView(game), saved = canonical([...values]), state = canonical(game.state);
    view.ui.image = imageNode;
    const nodes = node => [node, ...node.children.flatMap(nodes)];
    view.open({ type: 'settings' }); nodes(view.box).find(n => n.name === 'button:玩法说明').event('click');
    assert.equal(view.clickSounds, 1);
    assert.deepEqual(GUIDE_CHAPTERS.map(c => c.title), ['起步', '村民', '家庭', '建设', '守村']);
    for (let i = 0; i < GUIDE_CHAPTERS.length; i++) {
        view.box.getChildByName(`button:${GUIDE_CHAPTERS[i].title}`).event('click');
        const panel = view.current, rows = view.box.getChildByName('ScrollList');
        assert.equal(panel.tab, i); assert.equal(rows.offset, 0);
        rows.setOffset(rows.maximum);
        const button = nodes(rows.content).filter(n => n.name.startsWith('button:')).at(-1);
        const section = GUIDE_CHAPTERS[i].sections.find(topic => 'button:' + topic.title === button.name);
        assert(section);
        assert(!nodes(view.box).some(n => n.text === section.body));
        button.event('click');
        assert.equal(view.current, panel);
        assert.equal(nodes(view.box).filter(n => n.text === section.body).length, 1);
        nodes(view.box).find(n => n.name === 'button:' + section.title).event('click');
        assert.equal(view.current, panel);
        assert.equal(panel.index, undefined);
        assert(!nodes(view.box).some(n => n.text === section.body));
    }
    view.close(); assert(!game.pauses.has('CHOICE')); assert.equal(canonical([...values]), saved); assert.equal(canonical(game.state), state);
});

test('leaving a pressed button, ranking entry or tower cancels the engine click and its sound', () => {
    const { game } = session(), view = panelView(game), opened = [];
    game.state.legacy.bestNight = 1;
    const layout = { mapTop: 0, footerTop: 980, gateY: 680, height: 1280, safeTop: 0, resourcesX: 14, resourcesY: 124, statusY: 189, leftControlsY: 238, rightControlsY: 175, rightInset: 0 };
    view.ui.image = imageNode; view.open = panel => opened.push(panel);
    const hud = new GameHud(game, view.art, view.ui, view, () => {});
    // Label anchors are a fixture; touch targets retain the 2D scene pad offset.
    const anchors = { towerAnchor: i => PADS[i], gateAnchor: () => ({ x: 360, y: 680 }) };
    hud.draw(game.state, layout, { pads: PADS }, anchors);
    const toggle = hud.node.getChildByName('SideMenuLayer').getChildByName('SideMenuToggle');
    assert.equal(toggle.getChildByName('buttonFace').getChildByName('buttonText').text, '功能');
    assert.equal(hud.featureTarget('RankingButton'), toggle);
    toggle.event('click', { touchId: 42 });
    hud.clear(); hud.draw(game.state, layout, { pads: PADS }, anchors);
    assert.equal(hud.node.getChildByName('SideMenuLayer').getChildByName('SideMenuToggle').getChildByName('buttonFace').getChildByName('buttonText').text, '收起');
    view.clickSounds = 0;
    const resources = hud.node.getChildByName('VillageResourceReadout');
    assert.equal(hud.coinIcon.parent.parent, resources);
    assert(resources.getChildByName('readout:icon_population'));
    assert(hud.node.getChildByName('VillageStatusChip'));
    const { tower: target } = require(path.join(compiled, 'view/config/HudConfig.js')).HUD;
    const tower = hud.node.children.find(n => n.x === PADS[0].x + target.hitX && n.y === PADS[0].y + target.hitY && n.width === target.hitWidth);
    const left = hud.node.getChildByName('SideMenuLayer');
    const settings = left.getChildByName('button:设置'), ranking = hud.featureTarget('RankingButton');
    const expandedToggle = left.getChildByName('SideMenuToggle');
    assert.equal(settings.x, expandedToggle.x);
    assert.equal(settings.y, layout.leftControlsY);
    assert(settings.y + settings.height < expandedToggle.y);
    assert(expandedToggle.y + expandedToggle.height < ranking.parent.y + ranking.y);
    assert.equal(settings.x, ranking.parent.x + ranking.x);
    const entries = [settings, ranking, tower];
    const cancelled = [];
    Laya.InputManager = { cancelClick: id => cancelled.push(id) };
    for (const [index, entry] of entries.entries()) {
        assert(entry);
        const touch = { touchId: index };
        entry.event('down', touch);
        entry.event('out', { touchId: 9 }); // This pointer never pressed the entry.
        assert.equal(cancelled.length, index);
        entry.event('out', touch);
        assert.equal(cancelled.at(-1), touch.touchId);
        // A short release may still target the pressed node unless the engine click was cancelled.
        if (!cancelled.includes(touch.touchId)) entry.event('click', touch);
        assert.equal(view.clickSounds, index);
        assert.equal(opened.length, index);

        const tap = { touchId: 10 + index };
        entry.event('down', tap);
        entry.event('up', tap);
        entry.event('click', tap);
        entry.event('out', tap); // Native touch release emits a final MOUSE_OUT after CLICK.
        assert.equal(cancelled.length, index + 1);
        assert.equal(view.clickSounds, index + 1);
    }
    assert.deepEqual(opened, [{ type: 'settings' }, { type: 'ranking' }, { type: 'tower', index: 0 }]);
    assert.deepEqual(cancelled, [0, 1, 2]);

    const button = entries[0], face = button.getChildAt(0);
    const icon = face.getChildByName('buttonIcon'); assert(icon); assert.equal(icon.parent, face);
    const localIconPosition = [icon.x, icon.y];
    button.event('down', { touchId: 16 }); assert(face.scaleX > 1 && face.scaleY < 1);
    assert.deepEqual([icon.x, icon.y], localIconPosition, 'icon remains on the same pressed face rather than shifting separately');
    button.event('out'); // ScrollList already cancelled its pointer and sends a visual reset without event data.
    assert.deepEqual([face.scaleX,face.scaleY],[1,1]);
    assert.deepEqual(cancelled, [0, 1, 2]);
});

test('daily tasks and the three unlocked activities remain on the right when the left menu is closed', () => {
    const { game } = session(), view = panelView(game), opened = [];
    const { SIDE_FEATURES, TACTIC_UI } = require(path.join(compiled, 'view/config/TacticUiConfig.js'));
    const { HUD, LAYOUT } = require(path.join(compiled, 'view/config/HudConfig.js'));
    const { LAOHU521 } = require(path.join(compiled, 'config/Laohu521Config.js'));
    const { XUYONG_EXPRESS } = require(path.join(compiled, 'config/XuyongExpressConfig.js'));
    const { CHICKEN_STREAK } = require(path.join(compiled, 'config/ChickenStreakConfig.js'));
    const layout = { mapTop: 0, footerTop: 770, gateY: 670, height: 960, safeTop: 0, resourcesX: 14, resourcesY: 90, statusY: 150, leftControlsY: 200, rightControlsY: 150, rightInset: 0 };
    const anchors = { towerAnchor: i => PADS[i], gateAnchor: () => ({ x: 360, y: layout.gateY }) };
    view.ui.image = imageNode; view.open = panel => opened.push(panel);
    const redraw = revealing => { hud.clear(); hud.draw(game.state, layout, { pads: PADS }, anchors, undefined, false, revealing); };
    const hud = new GameHud(game, view.art, view.ui, view, redraw);
    const layer = () => hud.node.getChildByName('SideMenuLayer');
    const column = () => layer().getChildByName('SideMenuColumn');
    const right = () => layer().getChildByName('RightFeatureColumn');
    game.state.legacy.bestNight = game.state.completed = LAOHU521.unlockWaves - 1;
    redraw();
    assert.equal(hud.featureTarget('Laohu521Button', true), undefined);
    game.state.legacy.bestNight = game.state.completed = LAOHU521.unlockWaves;
    redraw('Laohu521Button');
    assert.deepEqual(right().children.map(node => node.name), ['Laohu521Button']);
    assert.equal(column().visible, false);
    game.state.legacy.bestNight = CHICKEN_STREAK.unlockWaves;
    game.state.completed = CHICKEN_STREAK.unlockWaves - 1;
    redraw();
    assert.equal(hud.featureTarget('ChickenStreakButton', true), undefined);
    game.state.completed = CHICKEN_STREAK.unlockWaves;
    redraw();
    assert.equal(column().visible, false);
    assert.deepEqual(right().children.map(node => node.name), ['DailyTasksButton', 'Laohu521Button', 'ChickenStreakButton']);
    assert.equal(right().x, LAYOUT.width - HUD.activity.right - HUD.activity.size - layout.rightInset);
    assert.equal(right().y, layout.rightControlsY);
    assert.equal(SIDE_FEATURES.find(entry => entry.panel === 'dailyTasks').category, 'activity');
    assert(layer().getChildByName('button:设置').mouseEnabled);
    const dailyTasks = hud.featureTarget('DailyTasksButton', true);
    assert.equal(dailyTasks.parent, right());
    const game521 = hud.featureTarget('Laohu521Button', true);
    assert.equal(game521.parent, right());
    assert(game521.y > dailyTasks.y + dailyTasks.height);
    const streak = hud.featureTarget('ChickenStreakButton', true);
    assert.equal(streak.parent, right());
    assert(streak.y > game521.y + game521.height);
    dailyTasks.event('click', { touchId: 1 });
    game521.event('click', { touchId: 2 });
    streak.event('click', { touchId: 3 });
    game.state.legacy.bestNight = XUYONG_EXPRESS.unlockWaves;
    redraw();
    assert.equal(hud.featureTarget('XuyongExpressButton', true), undefined);
    game.state.completed = XUYONG_EXPRESS.unlockWaves;
    redraw();
    const express = hud.featureTarget('XuyongExpressButton', true);
    assert.equal(express.parent, right());
    assert(express.y > streak.y + streak.height);
    express.event('click', { touchId: 4 });
    assert.deepEqual(opened, [{ type: 'dailyTasks' }, { type: 'laohu521' }, { type: 'chickenStreak' }, { type: 'xuyongExpress' }]);
    assert.equal(column().visible, false);
    assert.equal(hud.featureTarget('TacticsButton', true).parent, hud.node);
    assert.equal(column().visible, false);
    assert.equal(hud.featureTarget('ShopButton', true), undefined); // The first request expands and redraws.
    const { size, gap } = TACTIC_UI.side;
    assert.equal(column().visible, true);
    assert.equal(column().scrollRect, undefined);
    assert.deepEqual(column().children.map(node => [node.name, node.y, node.width, node.height]),
        SIDE_FEATURES.filter(({ category }) => category !== 'activity')
            .map(({ name }, i) => [name, i * (size + gap), size, size]));
    assert.equal(hud.featureTarget('ShopButton', true), column().getChildByName('ShopButton'));
    assert(!column().getChildByName('TacticsButton'));
    layer().getChildByName('SideMenuToggle').event('click', { touchId: 2 });
    assert.equal(column().visible, false);
    assert.equal(hud.featureTarget('TacticsButton', true).parent, hud.node);
    assert.equal(column().visible, false);

    const dots = name => hud.featureTarget(name, true).getChildByName('buttonFace').children
        .filter(node => ['Laohu521VisitHint', 'ChickenStreakChestHint', 'XuyongExpressOrderHint'].includes(node.name)).length;
    const activities = ['Laohu521Button', 'ChickenStreakButton', 'XuyongExpressButton'];
    assert.deepEqual(activities.map(dots), [1, 1, 1]);
    view.current = { type: 'laohu521', laohuJackpotTest: true };
    redraw();
    assert.equal(dots(activities[0]), 1);
    for (const type of ['laohu521', 'chickenStreak', 'xuyongExpress']) view.current = { type };
    game.state.coins = 1000;
    redraw();
    assert.deepEqual(activities.map(dots), [0, 0, 0]);
    game.state.chickenStreak = { target: 7, wins: 7, shown: 7 };
    game.state.xuyongExpress = { orders: 2, delivered: XUYONG_EXPRESS.ordersPerBonus };
    redraw();
    assert.deepEqual(activities.map(dots), [0, 1, 1]);
    delete game.state.chickenStreak;
    game.state.xuyongExpress.delivered = 0;
    redraw();
    assert.deepEqual(activities.map(dots), [0, 0, 1]);
    game.state.xuyongExpress.orders = 0;
    redraw();
    assert.deepEqual(activities.map(dots), [0, 0, 0]);
});

test('opening and closing help removes only CHOICE, leaving independent pauses intact', () => {
    const { game } = session(); game.command({ type: 'NIGHT' }); game.bell(); const view = panelView(game), tick = game.battle.tick;
    for (const reason of ['USER', 'BACKGROUND', 'WAIT_RESUME', 'SAVE_PENDING', 'DISABLED']) game.pause(reason);
    view.open({ type: 'guide', tab: 4 }); game.update(.25); assert.equal(game.battle.tick, tick);
    view.close(); assert.deepEqual([...game.pauses].sort(), ['USER', 'BACKGROUND', 'WAIT_RESUME', 'SAVE_PENDING', 'DISABLED'].sort());
    for (const reason of [...game.pauses]) game.resume(reason);
    game.update(RULE.step); assert.equal(game.battle.tick, tick + Math.floor(NIGHT_PACE.normal));
});

test('tower building is disabled before payment when short of coins or during night', () => {
    const { game } = session(), view = panelView(game); view.ui.image = () => ({}); view.ui.buildRow = () => {};
    game.state.coins = TOWER_BUILD_COINS - 1; view.open({ type: 'tower', index: 2 });
    const unavailable = view.box.children.find(n => n.name.startsWith('button:建造石炮塔'));
    const readout = view.box.children.find(n => n.getChildByName('readout:icon_coin')).getChildByName('readout:icon_coin');
    assert.equal(readout.getChildByName('readoutText').text, String(TOWER_BUILD_COINS));
    assert(!unavailable.handlers.click);
    game.state.coins++; view.open({ type: 'tower', index: 2 }); assert(view.box.children.find(n => n.name.startsWith('button:建造石炮塔')).handlers.click);
    game.command({ type: 'NIGHT' }); view.open({ type: 'tower', index: 2 });
    assert(!view.box.children.find(n => n.name.startsWith('button:建造石炮塔')).handlers.click);
});


test('settings restart asks once, cancellation is read-only and confirmation starts at day one', () => {
    const {game,values}=session(),view=panelView(game); const initial=canonical(game.state),saved=canonical([...values]);
    const nodes = node => [node, ...node.children.flatMap(nodes)];
    const restart = () => nodes(view.box).find(node => node.name === 'button:重新开村…');
    view.open({type:'settings'});
    restart().event('click'); assert.equal(view.current.type,'restart');
    assert.equal(canonical(game.state),initial); assert.equal(canonical([...values]),saved);
    view.box.getChildByName('button:取消').event('click'); assert.equal(view.current.type,'settings');assert.equal(canonical([...values]),saved);
    restart().event('click'); const revision=game.villageRevision;
    view.box.getChildByName('button:确认重新开村').event('click');assert.equal(game.villageRevision,revision+1);assert.equal(game.state.run,1);assert.equal(game.state.legacy.lastRationDate,null);
});

test('centered actions and paired confirmation buttons keep room above the lower gold frame', () => {
    const {game}=session(), view=panelView(game);
    view.ui.image=imageNode; view.art.portraitId=p=>p.id;
    view.open({type:'families'});
    const marriage=view.box.getChildByName('FamilyMarriageAction');
    const birth=view.box.getChildByName('FamilyBirthAction');
    assert(marriage.getChildByName('button:安排成家'));
    assert(birth.getChildByName('button:迎接孩子'));
    assert(view.box.getChildByName('ScrollList').y>birth.y+birth.height);
    for(const [type,secondary,primary] of [
        ['restart','取消','确认重新开村'],['tacticSlotUnlock','取消','确认解锁']
    ]){
        view.draw(game.state,{type,index:1,back:{type:'tactics'}});
        const cancel=view.box.getChildByName('button:'+secondary);
        const confirm=view.box.getChildByName('button:'+primary);
        assert.equal(cancel.y,confirm.y);
        assert.equal(cancel.height,confirm.height);
        assert(confirm.width>cancel.width && confirm.x>cancel.x+cancel.width);
        assert.equal(view.box.height-confirm.y-confirm.height,48);
    }
});

test('resizing an open guide preserves its panel, scroll list, offset and pause without writing a save', () => {
    const { GameView } = require(path.join(compiled, 'view/GameView.js'));
    const { GameLayout } = require(path.join(compiled, 'view/GameLayout.js'));
    const { game, values } = session(), overlay = new Sprite(), panels = panelView(game, overlay);
    panels.modal = () => { const box = new Sprite().size(668, 860); overlay.addChild(box); return box; };
    panels.open({ type: 'guide', tab: 4 });
    const box = overlay.getChildAt(0), rows = box.getChildByName('ScrollList'); rows.setOffset(rows.maximum);
    const panel = panels.current, offset = rows.offset, saved = canonical([...values]), state = canonical(game.state);
    const window = { windowWidth: 390, windowHeight: 844, statusBarHeight: 47, safeArea: { top: 47, bottom: 810 } };
    const menu = { width: 88, height: 32, top: 51, bottom: 83, left: 292, right: 380 };
    const view = Object.create(GameView.prototype);
    view.finalImpactInput = { hitArea: {} };
    Object.assign(view, { resources: { ready: () => true }, game, panels, overlay, layout: new GameLayout(window, menu), platform: { window: { ...window, windowHeight: 900, safeArea: { top: 47, bottom: 866 } }, menu },
        root: new Sprite(), tip: { pos() {} }, results:{observe(){}}, tacticNotices:{observe(){}}, observedVillageRevision: game.villageRevision,
        weakGuides: {}, openingGuide: { show() {}, hide() {} },
        village: { scene: { pads: PADS }, relayout() {}, sync() {}, syncRoad() {}, drawScenery() {}, towerAnchor: i => PADS[i], gateAnchor: () => ({ x: 360, y: 680 }) }, updateActors() {} });
    view.hud = new GameHud(game, panels.art, panels.ui, panels, () => view.refresh()); panels.ui.image = imageNode;
    view.resize();
    assert.equal(overlay.getChildAt(0), box); assert.equal(box.getChildByName('ScrollList'), rows);
    assert.equal(panels.current, panel); assert.equal(rows.offset, offset); assert.equal(panel.scroll, offset);
    assert(game.pauses.has('CHOICE')); assert.equal(canonical([...values]), saved); assert.equal(canonical(game.state), state);
});

test('night preparation opens enemy details and returns from spin training',()=>{
    const {game} = session(), view = panelView(game); view.ui.image = imageNode;
    learnPatrol(game.state);
    view.art.portraitId = () => 'portrait';
    const { SpriteFrames } = require(path.join(compiled, 'view/SpriteFrames.js'));
    const clips = require('../../../res/animations.json').animations;
    view.art.frameId = SpriteFrames.prototype.frameId.bind({animation: id => clips.find(clip => clip.id === id)});
    view.resources = { ready:()=>true, states:{night:{phase:'READY'}}, ensure:()=>{} };
    const nodes = node => [node,...node.children.flatMap(nodes)];
    const texts = () => nodes(view.box).map(node => node.text).filter(Boolean);
    const panel = {type:'start'}; view.open(panel);
    assert(texts().includes('2/2 已驻守'));
    assert(texts().includes('淡紫儿飞速旋转'));
    assert(texts().includes('城门耐久') && texts().includes('胜利基础结算'));
    assert(!texts().includes('基础结算合计'));
    view.layout.safeBottom = view.layout.safeTop + 650;
    view.refresh();
    const prepareList = view.box.getChildByName('ScrollList');
    const start = view.box.getChildByName('button:开始守村');
    assert(prepareList.maximum > 0);
    assert(prepareList.y + prepareList.height < start.y);
    assert(start.y + start.height + 48 === view.box.height);
    game.state.towers[0].operator=null;
    game.state.wave.entries.push({ ...game.state.wave.entries.at(-1), kind: 'enemy_runner' });
    game.state.wave.entries.push({ ...game.state.wave.entries.at(-1), kind: 'enemy_armored' });
    game.state.wave.entries.push({ ...game.state.wave.entries.at(-1), kind: 'enemy_boar' });
    view.box.getChildByName('button:敌情与收支').event('click',{});
    assert.equal(view.current.type,'nightDetails');
    assert.equal(view.current.back,panel);
    assert(texts().includes('基础结算合计'));
    assert(nodes(view.box).some(node => node.name === 'enemy_slime_walk_00'));
    for (const [id, name] of [['enemy_frog_walk_00','跃露蛙'], ['enemy_snail_walk_00','泥壳田螺']]) {
        assert(nodes(view.box).some(node => node.name === id));
        assert(texts().some(line => line.includes(name)));
    }
    const enemyDetails = view.box.getChildByName('ScrollList');
    enemyDetails.setOffset(enemyDetails.maximum);
    assert(nodes(view.box).some(node => node.name === 'enemy_taro_walk_00'));
    assert(texts().some(line => line.includes('撞头芋')));
    assert(!view.box.getChildByName('button:开始守村'));
    view.box.getChildByName('PanelBack').event('click',{});
    assert.equal(view.current,panel);
    assert(texts().includes('还有 1 座塔无人驻守'));
    assert(texts().includes('淡紫儿飞速旋转'));
    assert(!texts().includes('守村奖励合计'));
    nodes(view.box).find(node => node.name === 'PatrolDetails').event('click',{});
    assert.equal(game.state.phase,'DAY');
    assert.equal(view.current.type,'patrol');
    assert.equal(view.current.back,panel);
    view.box.getChildByName('PatrolDetailBack').event('click',{});
    assert.equal(view.current,panel);
    nodes(view.box).find(node => node.name === 'button:选英雄').event('click', {});
    assert.equal(view.current.type, 'heroCommittee');
    assert.equal(view.current.back, panel);
    assert(nodes(view.box).some(node => node.name === 'HeroRosterShopLink'));
    view.box.getChildByName('heroCommittee:back').event('click', {});
    assert.equal(view.current, panel);
});

test('synthesis reveals hero identity and the first trial reveals skills and stats', () => {
    const { game } = session(), view = panelView(game); view.ui.image = imageNode;
    const hero = 'Hero:zhizhuo';
    game.changed = () => view.refresh();
    const nodes = node => [node, ...node.children.flatMap(nodes)];
    const collect = () => nodes(view.box);
    const text = () => collect().map(node => node.text).filter(Boolean);
    view.open({ type: 'heroCommittee', id: hero, heroPortrait: hero });
    assert(text().includes('尚未发现') && collect().some(node => node.name === 'icon_question'));
    assert(!collect().some(n => n.name === 'HeroPortraitMask' || n.name.startsWith('HeroDetailSection:')));

    collect().find(node => node.name === 'HeroLockedShopLink').event('click');
    assert.equal(view.current.tab, 2);
    game.command({ type: 'DRAW_CARDS', size: 1, starter: true, previousSerial: 0 });
    assert(collect().some(n => n.name === 'CardCatalog:' + hero));
    assert(collect().some(n => n.name === 'zhizhuo_portrait'));
    assert(collect().some(n => n.name === 'HeroCardHead' && n.scrollRect));
    assert(text().includes('未合成英雄') && !text().some(label => /智卓/.test(label)));
    assert(!collect().find(n => n.name === 'CardCatalog:' + hero).mouseEnabled);
    view.box.getChildByName('CardCatalogTab:patrol').event('click');
    assert(collect().some(n => n.name === 'CardCatalog:spin') && !collect().some(n => n.name === 'CardCatalog:rapid'));

    view.open({ type: 'heroDraw', heroRevealedSerial: game.state.lastCardDraw.serial });
    assert(collect().some(n => n.name === 'zhizhuo_portrait'));
    assert(!collect().some(n => n.name === 'portrait_hero_zhizhuo_full'));

    view.open({ type: 'heroCommittee', id: hero, heroPortrait: hero });
    assert(text().includes('尚未合成'));
    assert(!text().some(label => /智卓|双瓶|传闻/.test(label)));
    assert(!collect().some(n => n.name === 'HeroPortraitMask' || n.name.startsWith('HeroDetailSection:')));
    collect().find(n => n.name === 'HeroCombineAction').event('click');
    assert.equal(view.current.type, 'spendConfirm');
    assert.equal(view.current.spend.title, '合成英雄');
    assert.equal(view.current.spend.image,'zhizhuo_portrait');
    assert(view.current.spend.avatarOnly);
    view.box.getChildByName('button:取消').event('click');
    assert(!game.state.heroCards.living[hero]);

    const port = game.saves.port, write = port.write;
    port.write = (key,value) => { if (key.startsWith('daidai_village.save.')) throw Error('write failed'); write(key,value); };
    collect().find(n => n.name === 'HeroCombineAction').event('click');
    try {
        view.box.getChildByName('button:确认合成').event('click');
        assert(game.saves.pending);
        assert(!game.state.heroCards.living[hero]);
        assert(!collect().some(n => n.name === 'HeroPortraitMask'));
    } finally { port.write = write; }
    game.retry();
    assert.equal(game.state.heroCards.cards[hero], 0);
    assert(text().includes('上阵完成一场防守后解锁技能详情') && text().some(label => /智卓/.test(label)));
    assert(!text().some(label => /挥瓶|双瓶|基础攻击|^技能$|^传闻$/.test(label)));
    const state = game.state;
    revealHeroEffects(state, [hero]);
    view.refresh();
    assert(text().includes('技能') && text().some(label => /挥瓶/.test(label)));
    delete state.heroCards.living[hero];
    view.refresh();
    assert(text().includes('技能') && text().some(label => /智卓/.test(label)));
});

test('shop catalog tabs filter cards and restore the same page and scroll after leaving it', () => {
    const { game } = session(), view = panelView(game);
    const { HERO_CARD_ROSTER } = require(path.join(compiled, 'config/HeroCardConfig'));
    const { TACTICS } = require(path.join(compiled, 'config/TacticConfig'));
    const { prepareTestOpening } = require(path.join(compiled, 'game/TestTools'));
    view.ui.image = imageNode;
    const panel = { type: 'shop', tab: 2 };
    prepareTestOpening(game.state);
    view.open(panel);
    const nodes = node => [node, ...node.children.flatMap(nodes)];
    const cards = () => nodes(view.box).filter(node => node.name.startsWith('CardCatalog:'));
    const tab = id => view.box.getChildByName('CardCatalogTab:' + id);
    const scroll = () => view.box.getChildByName('CardCatalogList');
    const offer = () => view.box.getChildByName('CardOffer');
    const summary = () => view.box.getChildByName('CardCatalogSummary').text;
    assert.equal(panel.shopCatalog.page, 'heroes');
    assert.equal(cards().length, HERO_CARD_ROSTER.length);
    assert.equal(summary(), `已发现 1 / ${HERO_CARD_ROSTER.length}`);
    const offerY = offer().y, tabsY = tab('heroes').y;
    scroll().setOffset(68);
    assert.equal(scroll().content.y, -68);
    assert.equal(offer().y, offerY);
    assert.equal(tab('heroes').y, tabsY);

    tab('patrol').event('click');
    assert.equal(cards().length, 1);
    assert.equal(summary(), '已发现 1 / 1');
    assert.equal(panel.shopCatalog.scroll.patrol, 0);
    tab('tactics').event('click');
    assert.equal(cards().length, TACTICS.length);
    assert.equal(summary(), `已发现 1 / ${TACTICS.length}`);
    assert(!cards().some(node => /spin|Hero:/.test(node.name)));

    view.open({ type: 'heroDraw', back: panel });
    view.box.getChildByName('CardDrawDone').event('click');
    assert.equal(view.current, panel);
    assert.equal(panel.shopCatalog.page, 'tactics');
    tab('heroes').event('click');
    assert.equal(scroll().content.y, -68);
    const detail = cards().find(node => node.name === 'CardCatalog:Hero:zhizhuo');
    detail.event('click');
    assert.equal(view.current.type, 'heroCommittee');
    view.box.getChildByName('heroCommittee:back').event('click');
    assert.equal(view.current.back, panel);
    view.box.getChildByName('heroCommittee:back').event('click');
    assert.equal(view.current, panel);
    assert.equal(scroll().content.y, -68);
});

test('hero roster and details reuse the full portrait and closing it preserves the current page', () => {
    const { game } = session(), view = panelView(game);
    const hero = 'Hero:songlei', frame = 'portrait_hero_songlei_full';
    game.state.heroCards.cards[hero] = 1;
    view.ui.image = (...args) => {
        const node = imageNode(...args);
        node.frame = args[1];
        return node;
    };
    const page = { type: 'heroCommittee', scroll: 355 };
    const card = () => view.box.getChildByName('ScrollList').content.getChildByName('heroCommittee:' + hero);
    view.open(page);
    assert(!card().getChildByName('HeroPortrait:' + hero));
    game.state.openingGuide.complete = true;
    game.state.heroCards.cards[hero] = 4;
    applyCommand(game.state, { type: 'SPEND_HERO_CARDS', id: hero, stars: 0, generation: 0 });
    const life = game.state.heroCards.living[hero];
    Object.assign(life, { years: 1, lived: 29 });
    view.refresh();
    const tapPortrait = () => {
        const button = card().getChildByName('HeroPortrait:' + hero);
        assert.equal(button.frame, frame);
        assert(!button.filters?.length);
        button.event('click', { stopPropagation() {} });
        const viewer = view.box.getChildByName('HeroPortraitMask').getChildByName('panel:英雄立绘');
        const fullPortrait = viewer.getChildByName('HeroPortraitFull');
        assert.equal(fullPortrait.frame, frame);
        assert(!fullPortrait.filters?.length);
        viewer.getChildByName('HeroPortraitClose').event('click');
        assert.equal(view.current, page);
        assert(!view.box.getChildByName('HeroPortraitMask'));
        assert.equal(page.scroll, 355);
    };
    tapPortrait();
    life.years = 14;
    page.heroPreview = hero;
    page.tab = 1;
    view.refresh();
    tapPortrait();
    assert.equal(page.tab, 1);
    assert.equal(page.heroPreview, hero);
});

test('newly drawn Zhoubo and Mingbo have finite head crops on the result and roster', () => {
    const { ZHOUBO } = require(path.join(compiled, 'config/ZhouboHeroConfig.js'));
    const { MINGBO } = require(path.join(compiled, 'config/MingboHeroConfig.js'));
    const { game } = session(), view = panelView(game);
    view.ui.image = imageNode;
    const portraits = [[ZHOUBO, 62, 96], [MINGBO, 103, 180]];
    view.art.contentBounds = id => {
        const [, w, h] = portraits.find(([hero]) => hero.portrait === id) ?? [null, 64, 64];
        return { rect: { w, h }, sourceSize: { w, h }, trimOffset: { x: 0, y: 0 } };
    };
    const nodes = node => [node, ...node.children.flatMap(nodes)];
    for (const [hero] of portraits) {
        game.state.heroCards.cards[hero.actorId] = 1;
        game.state.lastCardDraw = { serial: 1, size: 1, starter: false, entries: [{ id: hero.actorId, count: 1 }] };
        for (const panel of [{ type: 'heroDraw', heroRevealedSerial: 1 }, { type: 'heroCommittee' }]) {
            view.open(panel);
            const head = nodes(view.box).find(n => n.name === 'HeroCardHead' && n.getChildByName(hero.portrait));
            assert(head, `${panel.type}: ${hero.portrait}`);
            assert(Number.isFinite(head.y) && Number.isFinite(head.height) && head.height > 0);
            assert(Number.isFinite(head.getChildByName(hero.portrait).height));
        }
    }
});

test('the village house can open the existing expansion confirmation and return to the map', () => {
    const { game } = session(), view = panelView(game); view.ui.image = imageNode; game.changed = view.refresh;
    const { houseExpansionSpend } = require(path.join(compiled, 'view/panels/BuildingPanels.js'));
    const expand = () => view.confirmSpend(houseExpansionSpend(game.state), () => view.send({ type: 'BUILD', kind: 'HOUSE' }, false));
    const before = game.state.houses, wallet = game.state.coins, cost = houseExpansionSpend(game.state).coins;
    expand();
    assert.equal(view.current.type, 'spendConfirm'); assert(game.pauses.has('CHOICE'));
    view.box.getChildByName('button:取消').event('click', {});
    assert.equal(view.current, null); assert(!game.pauses.has('CHOICE'));
    assert.equal(game.state.houses, before); assert.equal(game.state.coins, wallet);
    expand();
    view.box.getChildByName('button:确认增建').event('click', {});
    assert.equal(view.current, null); assert(!game.pauses.has('CHOICE'));
    assert.equal(game.state.houses, before + 1); assert.equal(game.state.coins, wallet - cost);
});

test('disabled bulk repair has no clickable row behind it and a single repair stays available',()=>{
    const {game} = session(), view = panelView(game); view.ui.image=imageNode;
    game.state.gate=80; game.state.coins=20; view.open({type:'build'});
    const construction = view.current;
    const rows=view.box.getChildByName('ScrollList').content.children;
    const row=rows.find(node=>node.getChildByName('button:修一次'));
    assert(row); row.event('click',{}); row.getChildByName('RepairFull').event('click',{});
    assert.deepEqual([game.state.gate,game.state.coins],[80,20]);
    row.getChildByName('button:修一次').event('click',{});
    assert.equal(view.current.type,'spendConfirm');
    assert.deepEqual([game.state.gate,game.state.coins],[80,20]);
    view.box.getChildByName('button:确认修复').event('click',{});
    assert.equal(view.current, construction);
    assert.deepEqual([game.state.gate,game.state.coins],[120,13]);
    game.state.coins=14; view.refresh();
    const full=view.box.getChildByName('ScrollList').content.children.find(node=>node.getChildByName('RepairFull'));
    full.getChildByName('RepairFull').event('click',{});
    assert.equal(view.current.type,'spendConfirm');
    assert.deepEqual([game.state.gate,game.state.coins],[120,14]);
    view.box.getChildByName('button:确认修满').event('click',{});
    assert.equal(view.current,construction);
    assert.deepEqual([game.state.gate,game.state.coins],[200,0]);
});
test('construction orders available rows on entry but refreshes conditions in place after purchase',()=>{
    const {game}=session(),view=panelView(game);game.state.coins=35;
    let drawn=[];const buildRow=view.ui.buildRow.bind(view.ui);
    view.ui.buildRow=(...args)=>{const [,,,title,,,,reason,action]=args;drawn.push({title,reason,action});return buildRow(...args);};
    view.open({type:'build'});assert.deepEqual(view.current.rowOrder,['HERO_COMMITTEE','FACTORY','HOUSE','GATE','REPAIR']);
    assert(drawn[2].title.startsWith('民居扩建'));assert.equal(drawn[2].reason,null);view.current.scroll=90;
    drawn[2].action();
    assert.equal(view.current.type,'spendConfirm');
    assert.equal(game.state.coins,35);
    drawn=[];
    view.box.getChildByName('button:取消').event('click');
    assert.equal(view.current.type,'build');assert.equal(view.current.scroll,90);
    assert(drawn[2].title.startsWith('民居扩建'));
    drawn[2].action();view.box.getChildByName('button:确认增建').event('click');
    drawn=[];view.refresh();assert(drawn[2].title.startsWith('民居扩建'));assert(drawn[2].reason);assert.equal(view.current.scroll,90);
    view.close();view.open({type:'build'});assert.deepEqual(view.current.rowOrder,['HERO_COMMITTEE','FACTORY','GATE','HOUSE','REPAIR']);
});
test('family birth chooses the first eligible household and retries one charge', () => {
    const {game}=session(), view=panelView(game);
    view.ui.image=imageNode; view.art.portraitId=q=>q.id;
    game.changed=()=>view.refresh();
    applyCommand(game.state,{type:'FAMILY',a:game.state.people[4].id,b:game.state.people[5].id});
    const [a,b]=game.state.families;
    a.lastBirth=game.state.completed;
    game.state.coins=RULE.birthCost;
    const panel={type:'families'};
    view.open(panel);
    const card=()=>view.box.getChildByName('FamilyBirthAction');
    const babyButton=()=>card().getChildByName('button:迎接孩子');
    assert(card().children.some(node=>node.text?.includes(game.state.people.find(q=>q.id===b.partners[0]).name)));
    assert(card().getChildByName('readout:icon_coin').children.some(node=>node.text===`${RULE.birthCost} 尔币`));
    const port=game.saves.port, write=port.write, before=game.state.people.length;
    port.write=(key,value)=>{if(key.startsWith('daidai_village.save.')) throw Error('write failed');write(key,value);};
    const button=babyButton();
    try {
        button.event('click'); button.event('click');
        assert(game.saves.pending);
        assert.equal(game.state.people.length,before);
        assert.equal(game.state.coins,RULE.birthCost);
    } finally {port.write=write;}
    game.retry();
    assert.equal(view.current,panel);
    assert.equal(game.state.coins,0);
    assert.equal(game.state.people.length,before+1);
    assert.deepEqual(game.state.people.at(-1).parents,b.partners);
    assert.equal(game.guides.get('birthAction'),1);
    button.event('click');
    assert.equal(game.state.people.length,before+1);
    assert(!babyButton().mouseEnabled);
});

test('both family actions stay above the scrollable read-only family list', () => {
    const {game,values}=session(), view=panelView(game), s=game.state;
    view.ui.image=imageNode;view.art.portraitId=q=>q.id;
    const money=canonical([...values]);
    view.open({type:'families'});
    const card=name=>view.box.getChildByName(name);
    const marriage=()=>card('FamilyMarriageAction').getChildByName('button:安排成家');
    const birth=()=>card('FamilyBirthAction').getChildByName('button:迎接孩子');
    assert(marriage().mouseEnabled && birth().mouseEnabled);
    for(const name of ['FamilyMarriageAction','FamilyBirthAction']){
        const icon=card(name).getChildByName(name+'Icon');
        assert.equal(icon.width,74);
        assert.equal(icon.height,74);
        assert.equal(icon.y*2+icon.height,card(name).height);
    }
    assert.equal(marriage().x,birth().x);
    assert.equal(marriage().y,birth().y);
    s.coins=0;view.refresh();
    assert(marriage().mouseEnabled && !birth().mouseEnabled);
    assert(card('FamilyBirthAction').children.some(n=>n.text===`还缺 ${RULE.birthCost} 尔币`));
    assert(!card('FamilyBirthAction').getChildByName('readout:icon_coin'));
    for(const safeHeight of [740,864,1190]){
        view.layout.safeBottom=view.layout.safeTop+safeHeight;view.refresh();
        const list=card('ScrollList');
        assert(list.y >= card('FamilyBirthAction').y + card('FamilyBirthAction').height + 8);
        assert(list.rowVisible(0,108));
        assert(!list.content.children[0].children[0].getChildByName('button:迎接孩子'));
    }
    const parents=s.families[0].partners.map(id=>s.people.find(q=>q.id===id));
    s.houses=39;s.people=[];s.families=[];
    for(let i=0;i<20;i++){
        const pair=parents.map((q,j)=>({...q,id:`1:${2*i+j+1}`}));
        s.people.push(...pair);
        s.families.push({id:`1:f${i+1}`,partners:pair.map(q=>q.id),lastBirth:null});
    }
    view.refresh();
    card('ScrollList').setOffset(790);
    view.refresh();
    assert.equal(card('ScrollList').offset,790);
    assert(card('ScrollList').content.children.length<12);
    assert.equal(canonical([...values]),money);
});

test('family automatically arranges the first legal pair and rejects a stale double click', () => {
    const {game}=session(), view=panelView(game);
    const { canMarry }=require(path.join(compiled,'game/VillageRules.js'));
    view.ui.image=imageNode;view.art.portraitId=q=>q.id;
    game.changed=()=>view.refresh();
    const s=game.state, count=s.families.length;
    const first=s.people.find(a=>s.people.some(b=>canMarry(s,a,b)));
    const second=s.people.find(b=>canMarry(s,first,b));
    const panel={type:'families'};
    view.open(panel);
    const card=view.box.getChildByName('FamilyMarriageAction');
    assert(card.children.some(n=>n.text?.includes(first.name) && n.text?.includes(second.name)));
    const button=card.getChildByName('button:安排成家');
    button.event('click');button.event('click');
    assert.equal(view.current,panel);
    assert.equal(game.state.families.length,count+1);
    assert.deepEqual(game.state.families.at(-1).partners,[first.id,second.id]);
    assert.equal(game.guides.get('marriageAction'),1);
});
test('night operator selection reads live reassignment and excludes the current guard',()=>{
    const {game}=session(),view=panelView(game), tagged=[];
    view.art.portraitId=q=>q.id;
    view.ui.listItem=(parent,_desc,portrait,_y,click)=>{
        const row = new Sprite().size(580, 118); row.name=portrait; row.on('click',null,click); parent.addChild(row); return row;
    };
    view.ui.personRibbon=(row,frame)=>{ assert.equal(frame,'tag_recommended'); tagged.push(row.name); };
    const pendingGuard=game.state.people[4], spare=game.state.people[5], released=game.state.towers[0].operator;
    pendingGuard.job='WAITING'; spare.job='WAITING'; spare.traits=['trait_nimble'];
    game.state.people.find(p => p.id === released).job = 'WAITING';
    game.command({type:'NIGHT'});game.pause('CHOICE');const id=pendingGuard.id;assert(game.reassign(0,id));
    assert.notEqual(game.state.towers[0].operator,id);view.open({type:'operators',index:0});assert(!view.current.rowOrder.includes(id));
    assert.equal(view.current.rowOrder[0],released);
    assert.deepEqual(tagged,[released,spare.id]); assert.equal(view.current.rowOrder.length,game.state.people.length - 1);
    assert(view.current.rowOrder.includes(game.battle.base.patrol.captain));
    const card = () => view.box.getChildByName('ScrollList').content.children[0];
    card().getChildByName(released).event('click');
    assert.equal(game.battle.base.towers[0].operator,id);
    card().getChildByName('button:选此人').event('click');
    assert.equal(game.battle.base.towers[0].operator,released);
    assert.notEqual(game.state.towers[0].operator,id);
    assert.equal(view.current.type,'tower');
});
test('role recommendations shortlist three pending adults by benefit and retain stable ties',()=>{
    const { recommendedPeople }=require(path.join(compiled,'view/RoleRecommendations'));
    const s=createGame(7), template=s.people[0];
    const candidate=(id,extra={})=>({...template,id,job:'WAITING',traits:['trait_crafty'],...extra});
    const people=[candidate('working',{job:'SEWING',quality:"ELITE"}),candidate('first'),candidate('second'),candidate('third'),
        candidate('elite',{quality:"ELITE"}),candidate('guard',{quality:"ELITE"}),candidate('elder',{nights:0})];
    const towers=[{...s.towers[0],operator:'guard'}];
    assert.deepEqual(recommendedPeople(people,'SEWING',towers).map(p=>p.id),['elite','first','second']);
    assert.deepEqual(recommendedPeople(people,'SEWING',[]).map(p=>p.id),['elite','guard','first']);
});
test('factory and person detail link to the same tab-free roster and focus the resident', () => {
    const {game} = session(), view = panelView(game), s = game.state;
    view.art.portraitId = q => q.id;
    view.ui.image = imageNode;
    const nodes = node => [node, ...node.children.flatMap(nodes)];
    const get = name => nodes(view.box).find(node => node.name === name);
    const worker = s.people.find(q => q.job === 'SEWING');
    const distant = s.people.at(-1);

    const factory = {type:'factory'};
    view.open(factory);
    get('FactoryRosterLink').event('click');
    assert.equal(view.current.type, 'people');
    assert.equal(view.current.back, factory);
    assert.equal(view.current.preview, worker.id);
    for (const tab of ['电子厂', '待安排', '养老']) assert(!get('button:' + tab));
    assert(get('button:撤掉工厂岗位'));

    const detail = {type:'person', id:distant.id, tab:2};
    view.open(detail);
    get('button:去名册安排 ›').event('click');
    assert.equal(view.current.type, 'people');
    assert.equal(view.current.back, detail);
    assert.equal(view.current.preview, distant.id);
    assert(get('RosterAssignment:' + distant.id));
    get('PanelBack').event('click');
    assert.equal(view.current, detail);
});
test('factory view quotes night rewards, keeps price confirmation and returns to the current factory level', () => {
    const { game } = session(), view = panelView(game);
    const { SEWING } = require(path.join(compiled, 'config/RuleConfig'));
    const nodes = node => [node, ...node.children.flatMap(nodes)];
    const find = name => nodes(view.box).find(node => node.name === name);
    view.ui.image = imageNode;
    view.art.portraitId = p => p.id;
    game.changed = () => view.refresh();
    const back = { type: 'build' }, factory = { type: 'factory', back };
    game.state.coins = 200;
    view.open(factory);
    assert(nodes(view.box).some(node => node.text === '守村成功后结算'));
    assert(!find('SewingProgress'));
    for (let i = 0; i < SEWING.batchMs / 250; i++) game.update(.25);
    view.advance(.25);
    assert.equal(game.state.coins, 200);
    find('button:升级电子厂').event('click');
    assert.equal(view.current.type, 'spendConfirm');
    assert.equal(game.state.factory.level, 1);
    find('button:确认升级').event('click');
    assert.equal(view.current, factory);
    assert.equal(game.state.factory.level, 2);
    assert.equal(game.state.coins, 200 - upgradeCost('FACTORY', 1).coins);
    find('PanelBack').event('click');
    assert.equal(view.current, back);
});

test('a short screen displays the full victory breakdown and collect button without scrolling', () => {
    const { game } = session(), view = panelView(game); view.ui.image = imageNode;
    const { drawNightResult } = require(path.join(compiled, 'view/panels/NightResultPanel'));
    const safeHeight = 680;
    let claimed = false;
    const { box, sources, animate } = drawNightResult(view, { night: 12, base: 54, sewing: 25, boss: 15, total: 141,
        gatePercent: 82, stars: 3, multiplier: 1.5, bonus: 47, ordinaryTotal: 94,
        patrol: { deployments: 5, kills: 15 } }, false, () => claimed = true, safeHeight);
    assert(box.height < safeHeight);
    assert.equal(box.getChildByName('ScrollList'), undefined);
    const body = box.getChildByName('NightVictoryBody'), claim = box.getChildByName('button:收下');
    assert(body.y + body.height * body.scaleY < claim.y);
    assert.equal(body.getChildByName('NightVictoryStars').getChildByName('NightVictoryStar2').width, 114);
    assert(box.height > claim.y + claim.height);
    const texts = node => [node.text, ...node.children.flatMap(texts)].filter(Boolean);
    assert(!texts(box).includes('村中变化'));
    assert(!texts(body).includes('城门耐久'));
    assert(!texts(body).includes('82%'));
    assert(animate(0));
    assert.equal(animate(2), false);
    const badge = body.getChildByName('NightVictoryStars').children.find(node => node.getChildByName('NightVictoryGrade'));
    const rank = badge.getChildByName('readout:icon_victory_star');
    assert(rank.visible && rank.getChildByName('readoutText').text === '3' && texts(body).includes('+141'));
    assert(!badge.getChildByName('NightVictoryGrade').visible);
    assert(texts(body).includes('击败首领'));
    assert(texts(body).includes('淡紫儿出征 5 人次 · 击败 15 名来敌'));
    assert.equal(sources.length, 1);
    claim.event('click');
    assert(claimed);
});

test('a 107-person roster mounts only the window and each remounted callback targets the correct person',()=>{
    const {game}=session(),view=panelView(game),template=game.state.people[0];
    game.state.people=Array.from({length:107},(_,i)=>({...template,id:`1:${i+1}`}));game.state.families=[];view.art.portraitId=q=>q.id;
    const clicks=[];view.ui.listItem=(parent,desc,portrait,y,fn)=>{const node=new Sprite();node.name=portrait;node.on('click',null,fn);parent.addChild(node);};
    const roster={type:'people'};view.open(roster);const rows=view.box.getChildByName('ScrollList');assert(rows.content.children.length<12);
    const old=rows.content.children[0];rows.setOffset(rows.maximum);assert(old.destroyed);assert(rows.content.children.length<12);
    const last=rows.content.children.at(-1).children[0];assert.equal(last.name,'1:107');view.open=p=>clicks.push(p);last.event('click');
    assert.deepEqual(clicks,[{type:'person',id:'1:107',back:roster}]);rows.setOffset(0);assert.equal(rows.content.children[0].children[0].name,'1:1');
});
test('the roster uses one arrangement button for weekday jobs and night towers', () => {
    const { game } = session(), view = panelView(game), s = game.state;
    view.ui.image = imageNode; view.art.portraitId = q => q.id;
    const target = { ...s.people[0], id: 'sewing:candidate', job: 'WAITING' };
    s.people.unshift(target);
    s.factory.level = 10;
    const panel = { type: 'people' };
    view.open(panel);
    const rows = () => view.box.getChildByName('ScrollList').content;
    const first = () => rows().children[0];
    assert.deepEqual(first().children.slice(1).map(node => node.name), ['button:安排']);
    first().getChildByName('button:安排').event('click');
    assert.equal(view.current, panel);
    assert.equal(panel.preview, target.id);
    assert.equal(target.job, 'WAITING');
    const assignment = () => rows().getChildByName('RosterAssignment:' + target.id);
    const tower = s.towers.findIndex(t => t.kind && t.operator !== target.id);
    const commands = []; view.send = c => { commands.push(c); };
    assignment().getChildByName('button:安排进厂').event('click');
    assignment().getChildByName(`button:第${tower + 1}塔`).event('click');
    assert.deepEqual(commands, [
        { type: 'JOB', id: target.id, job: 'SEWING' },
        { type: 'OPERATOR', id: target.id, index: tower }
    ]);
    for (const slot of s.towers) if (!slot.kind) Object.assign(slot, { kind: 'ARROW', level: 1 });
    view.refresh();
    const towerButtons = assignment().children.filter(node => /^button:.*\d塔$/.test(node.name));
    assert.equal(towerButtons.length, 6);
    assert.equal(new Set(towerButtons.map(button => button.y)).size, 2);
    for (const button of towerButtons) {
        assert(button.x + button.width <= assignment().width);
        assert(button.y + button.height <= assignment().height);
    }
    assignment().getChildByName('button:第6塔').event('click');
    assert.deepEqual(commands.at(-1), { type: 'OPERATOR', id: target.id, index: 5 });
    first().getChildByName('button:收起').event('click');
    assert.equal(assignment(), undefined);
    assert.equal(view.current, panel);
    s.factory.level = 1;
    first().getChildByName('button:安排').event('click');
    assignment().getChildByName('button:换到电子厂').event('click');
    assert.equal(view.current, panel);
    assert.equal(panel.rosterIncoming, target.id);
    const incumbent = s.people.find(q => q.job === 'SEWING');
    rows().getChildByName('RosterPerson:' + incumbent.id).getChildByName('button:换下').event('click');
    assert.deepEqual(commands.at(-1), { type: 'JOB', id: target.id, job: 'SEWING', replace: incumbent.id });
    delete panel.pendingChoice;
    view.box.getChildByName('button:结束选人').event('click');
    assert.equal(view.current, panel);
    assert(assignment());
});
test('the rightmost village footer uses the hero portrait and opens the hero roster', () => {
    const { game } = session(), view = panelView(game);
    const { HERO } = require(path.join(compiled, 'config/HeroConfig.js'));
    const { GameView } = require(path.join(compiled, 'view/GameView.js'));
    view.ui.image = (parent, id, ...bounds) => Object.assign(imageNode(parent, id, ...bounds), { assetId: id });
    const hud = new GameHud(game, view.art, view.ui, view, () => {});
    const layout = {mapTop:280,footerTop:980,gateY:680,height:1280,safeTop:0,dateY:42,resourcesY:124};
    const anchors = {towerAnchor:i=>PADS[i],gateAnchor:()=>({x:360,y:680})};
    hud.draw(game.state, layout, { pads: PADS }, anchors);
    const button = hud.node.getChildByName('button:英雄');
    hud.node.visible = button.visible = true;
    button.localToGlobal = point => point;
    assert(button.x > hud.node.getChildByName('button:建设').x);
    assert.equal(button.getChildByName('buttonFace').getChildByName('buttonIcon').assetId, HERO.portrait);
    assert.equal(hud.node.getChildByName('button:家谱'), undefined);
    game.command({ type: 'DRAW_CARDS', size: 1, starter: true, previousSerial: 0 });
    const guide = { game, hud, layout, panels: view, overlay: new Sprite(), openingGuide: {
        show: (_layout, text, target) => {
            assert.match(text, /右下角「英雄」/);
            assert(target === button);
        }
    } };
    assert(GameView.prototype.updateOpeningGuide.call(guide, true));
    button.event('click', {});
    assert.equal(view.current.type, 'heroCommittee');
});
test('essence targets show retirement and uses before confirmation, soonest first',()=>{
    const {game}=session(),view=panelView(game),s=game.state;
    view.ui.image=imageNode;view.art.portraitId=()=> 'portrait';s.legacy.bestNight=50;
    game.villageItems.saveItems({liang_essence: 1});
    s.people.forEach(p=>p.retirementDelayUses=3);
    const [later,soon]=s.people;
    Object.assign(later,{nights:12,retirementDelayUses:0});Object.assign(soon,{nights:2,retirementDelayUses:2});
    const before=canonical(s);
    const bag={type:'backpack'};
    view.open(bag);
    const contents=()=>view.box.getChildByName('ScrollList').content;
    contents().getChildByName('BackpackItem:liang_essence').event('click');
    const rows=contents().children.filter(row=>row.name.startsWith('EssenceTarget:'));
    assert.deepEqual(rows.map(r=>r.name),[soon,later].map(p=>'EssenceTarget:'+p.id));
    assert(rows[0].children.some(c=>c.text==='距退休 2 天 · 还可用 1 次'));
    assert.equal(view.current,bag);
    rows[0].getChildByName('button:使用').event('click');
    assert.equal(view.current.type,'essenceConfirm');assert.equal(view.current.id,soon.id);
    assert.equal(canonical(s),before);
});
test('the tactics page keeps one corner badge when a tactic is both unread and affordable',()=>{
    const {game}=session(),view=panelView(game),{TACTICS}=require(path.join(compiled,'config/TacticConfig'));
    view.ui.image=imageNode;game.state.completed=game.state.legacy.bestNight=50;
    const unread=new Set(TACTICS.slice(-2).map(t=>t.id));
    view.tacticsNotices={get unread(){return unread.size>0},hasUnread:id=>unread.has(id),markSeen:id=>unread.delete(id)};
    const panel={type:'tactics'}, focus=TACTICS.at(-2);
    view.open(panel);
    const list=()=>view.box.getChildByName('ScrollList');
    const row=id=>list().content.getChildByName('TacticCard:'+id);
    const inspect=id=>row(id).getChildByName('TacticInspect');
    const badge=id=>row(id).getChildByName('TacticReadHint');
    const action=id=>row(id).getChildByName('TacticChoiceActionHint');
    assert(badge(focus.id));assert(badge(TACTICS.at(-1).id));
    assert(!action(focus.id));
    game.state.coins=400;view.refresh();
    assert(!badge(focus.id));
    assertCellBadge(row(focus.id), 'TacticChoiceActionHint');
    assert(!badge(TACTICS.at(-1).id) && action(TACTICS.at(-1).id));
    game.state.coins=0;view.refresh();
    list().setOffset(list().maximum);
    const saved=list().offset;
    inspect(focus.id).event('click');
    assert.equal(view.current,panel);assert.equal(panel.preview,focus.id);
    assert.deepEqual([...unread],[TACTICS.at(-1).id]);
    assert(!badge(focus.id));assert(badge(TACTICS.at(-1).id));
    assert(!action(focus.id));
    inspect(focus.id).event('click');
    assert.equal(view.current,panel);assert.equal(panel.preview,undefined);assert.equal(panel.scroll,saved);
});
test('the single list opens anonymous lore and revealed details inline and confirms learning separately',()=>{
    const {game}=session(),view=panelView(game),{TACTICS}=require(path.join(compiled,'config/TacticConfig'));
    view.ui.image=imageNode;const labels=n=>[n.text||'',...n.children.flatMap(labels)].join(' ');
    const nodes=n=>[n,...n.children.flatMap(nodes)];
    const list=()=>view.box.getChildByName('ScrollList');
    const card=id=>list().content.getChildByName(`TacticCard:${id}`);
    const expanded=()=>list().content.getChildByName('TacticDetails');
    game.state.legacy.bestNight=3;
    for(const [waves,revealed]of [[3,1],[4,1],[5,2],[9,2],[10,3],[14,3],[15,4],[19,4],[20,5],[24,5],[25,6],[29,6],[30,7],[34,7],[35,8],[39,8],[40,9],[44,9],[45,10],[49,10],[50,11]]){
        game.state.completed=waves;view.open({type:'tactics'});const content=list().content;
        assert.equal(content.children.filter(c=>c.name.startsWith('TacticCard:')).length,revealed);
        assert.equal(content.children.filter(c=>c.name==='UnknownTactic').length,TACTICS.length-revealed);
        for(const t of TACTICS.slice(revealed))assert(!labels(view.box).includes(t.name));
        for(const t of TACTICS)assert(!labels(view.box).includes(t.lore));
    }
    game.state.completed=1;
    const panel={type:'tactics'};
    view.open(panel);
    const before=JSON.stringify(game.state.tactics);
    list().setOffset(list().maximum);
    const locked=()=>list().content.children.filter(row=>row.name==='UnknownTactic').at(-1);
    const last=TACTICS.at(-1);
    locked().getChildByName('TacticInspect').event('click');
    assert.equal(view.current,panel);assert.equal(panel.preview,last.id);
    const lockedLore=nodes(expanded()).find(node=>node.name==='TacticLore');
    assert.equal(lockedLore.text,last.lore);assert(lockedLore.height>=lockedLore.textHeight);
    assert(!labels(locked()).includes(last.name) && !labels(locked()).includes(last.summary));
    assert(!labels(expanded()).includes(last.name) && !labels(expanded()).includes(last.summary));
    assert(!locked().getChildByName('button:学习并装配'));
    locked().getChildByName('TacticInspect').event('click');
    assert.equal(expanded(),undefined);

    game.state.completed=50;view.refresh();
    for(const {id} of TACTICS){
        const t = tacticDefinition(id);
        card(t.id).getChildByName('TacticInspect').event('click');
        assert.equal(view.current,panel);assert.equal(panel.preview,t.id);
        assert(expanded().getChildByName('TacticEffect').text.includes(t.detail ?? t.summary));
        assert.equal(expanded().getChildByName('TacticLore'),undefined);
        assert(labels(card(t.id)).includes(t.summary));
        expanded().getChildByName('button:使用').event('click');
        const timing=expanded().getChildByName('TacticTiming').text;
        assert(timing.includes(t.usesPerNight === undefined ? `冷却型 · ${t.cooldownSeconds} 秒` : `每场 ${t.usesPerNight} 次`));
        expanded().getChildByName('button:传闻').event('click');
        const lore=expanded().getChildByName('TacticLore');
        assert.equal(lore.text,t.lore);assert(lore.height>=lore.textHeight);
        assert.equal(expanded().getChildByName('TacticEffect'),undefined);
    }
    assert.equal(JSON.stringify(game.state.tactics),before);
    game.state.completed=10;const tactic=tacticDefinition(TACTICS[1].id);
    game.state.coins=1;view.open({type:'tactics'});
    assert(labels(card(tactic.id)).includes(String(tactic.coins)));
    assert(!labels(card(tactic.id)).includes(`1/${tactic.coins}`));
    assert(!card(tactic.id).getChildByName('button:学习并装配').handlers.click);
    game.state.coins=tactic.coins;
    const commands=[];view.send=command=>commands.push(command);
    view.open({type:'tactics'});
    view.box.getChildByName('TacticSlot:1').event('click');
    const source=view.current;
    const learn=()=>card(tactic.id).getChildByName('button:学习并装配').event('click');
    learn();
    assert.equal(view.current.type,'spendConfirm');
    assert.equal(view.current.back,source);
    assert.deepEqual(commands,[]);
    view.box.getChildByName('button:取消').event('click');
    assert.equal(view.current,source);
    assert.deepEqual(commands,[]);
    learn();
    view.box.getChildByName('button:确认学习').event('click');
    assert.equal(view.current,source);
    assert.deepEqual(commands,[{type:'TACTIC_LEARN',id:tactic.id,slot:0}]);
    game.state.completed=0;
    view.open({type:'guide',tab:4});for(const t of TACTICS.slice(1))assert(!labels(view.box).includes(t.name));
});

test('round slots open a separate confirmation, and the spotlight guide can be skipped across views', () => {
    const { game, values } = session(), view = panelView(game);
    view.ui.image = imageNode;
    const guide = () => view.box.getChildByName('TacticSlotGuide');
    const choose = i => view.box.getChildByName(`TacticSlot:${i}`).event('click');
    const confirm = () => view.box.getChildByName('button:确认解锁');
    const panel = { type: 'tactics', scroll: 186 };
    game.guides.mark('tacticChange');
    game.guides.mark('tacticAction');
    game.state.completed = game.state.legacy.bestNight = 14;
    view.open(panel);
    const icon = view.box.getChildByName('TacticSlot:1').getChildByName('buttonFace').getChildByName('TacticSlotIcon');
    assert.equal(icon.width, icon.height);
    assert(!guide() && !view.box.getChildByName('TacticSlotUnlock'));
    const before = canonical(game.state);
    choose(2);
    assert(!confirm().handlers.click);
    assert(view.box.children.some(node => node.text === '还需守住 1 波'));
    assert.equal(canonical(game.state), before);
    view.box.getChildByName('button:取消').event('click');
    assert.equal(view.current, panel);
    assert.equal(panel.scroll, 186);
    game.state.completed = 15; game.state.coins = TACTIC_SLOTS[0].coins - 5; view.refresh();
    assert(guide());
    assert(!view.box.getChildByName('TacticSlot:2').getChildByName('TacticSlotUnlockHint'));
    assert.equal(view.box.getChildByName('TacticSlotSpotlight').mouseEnabled, false);
    const list = view.box.getChildByName('ScrollList');
    assert(list.y + list.height <= guide().y && guide().y + guide().height < view.box.height);
    choose(2);
    assert(view.box.children.some(node => node.name === 'readout:icon_coin' && node.getChildByName('readoutText')?.text === '还缺 5'));
    assert(!confirm().handlers.click);
    view.box.getChildByName('button:取消').event('click');
    choose(3);
    assert(view.box.children.some(node => node.text === '请按顺序解锁战技槽'));
    assert(!confirm().handlers.click);
    view.box.getChildByName('button:取消').event('click');
    view.box.getChildByName('button:跳过').event('click');
    assert(!guide());
    assert.equal(JSON.parse(values.get('daidai_village.guides')).progress.slot, 1);
    const reopened = panelView(game); reopened.ui.image = imageNode;
    reopened.open({ type: 'tactics' });
    assert(!reopened.box.getChildByName('TacticSlotGuide'));
    game.state.coins = TACTIC_SLOTS[0].coins; view.refresh();
    assertCellBadge(view.box.getChildByName('TacticSlot:2'), 'TacticSlotUnlockHint');
    assert(!view.box.getChildByName('TacticSlot:3').getChildByName('TacticSlotUnlockHint'));
    game.state.phase = 'NIGHT'; view.refresh();
    assert(!view.box.getChildByName('TacticSlot:2').handlers.click && !guide());
});

test('slot purchase selects the new empty slot only after a successful save or retry', () => {
    const { game } = session(), view = panelView(game);
    const { generateWave } = require(path.join(compiled, 'game/WaveGenerator.js'));
    view.ui.image = imageNode;
    const panel = { type: 'tactics', scroll: 186 };
    const progress = wins => {
        Object.assign(game.state, { completed: wins, day: wins + 1, coins: 400 });
        game.state.legacy.bestNight = wins;
        game.state.wave = generateWave(game.state);
    };
    progress(15);
    view.open(panel);
    game.changed = () => view.refresh();
    const original = game.saves.port.write;
    game.saves.port.write = () => { throw Error('一次写盘错误'); };
    view.box.getChildByName('TacticSlot:2').event('click');
    const confirmation = view.current;
    view.box.getChildByName('button:确认解锁').event('click');
    assert(game.saves.pending);
    assert.equal(view.current, confirmation);
    assert.equal(confirmation.pendingSlotUnlock, 1);
    assert.equal(panel.scroll, 186);
    assert.equal(game.state.coins, 400);
    game.saves.port.write = original;
    game.retry();
    assert.equal(view.current, panel);
    assert.equal(view.current.index, 1);
    assert.equal(panel.scroll, 0);
    assert.equal(confirmation.pendingSlotUnlock, undefined);
    assert.deepEqual([game.state.coins, game.state.tactics.extraSlots], [400 - TACTIC_SLOTS[0].coins, [null]]);
    progress(35); view.open(panel, true);
    view.box.getChildByName('TacticSlot:3').event('click');
    view.box.getChildByName('button:确认解锁').event('click');
    assert.equal(view.current, panel);
    assert.equal(view.current.index, 2);
    assert.deepEqual([game.state.coins, game.state.tactics.extraSlots], [400 - TACTIC_SLOTS[1].coins, [null, null]]);
    assert(!view.box.getChildByName('TacticSlotUnlock'));
});

test('tactic reminders continue from an actionable slot to the candidate and clear on filling it', () => {
    const { game } = session(), view = panelView(game);
    const { DEFAULT_TACTIC, SHIELD_TACTIC } = require(path.join(compiled, 'config/TacticConfig'));
    const { tacticActionReady } = require(path.join(compiled, 'view/panels/TacticLoadoutPanels'));
    view.ui.image = imageNode;
    const s = game.state;
    s.completed = s.legacy.bestNight = 5;
    s.coins = 100;
    const overview = { type: 'tactics' };
    view.open(overview);
    const badge = (button, name) => button.getChildByName('buttonFace').getChildByName(name);
    const slot = n => view.box.getChildByName(`TacticSlot:${n}`);
    const row = id => view.box.getChildByName('ScrollList').content.getChildByName('TacticCard:' + id);
    assert(tacticActionReady(s));
    assert(!slot(1).getChildByName('TacticSlotActionHint'));
    slot(1).event('click');
    assert.equal(view.current, overview);
    assert(!row(DEFAULT_TACTIC).getChildByName('button:卸下'));
    assertCellBadge(row(SHIELD_TACTIC), 'TacticChoiceActionHint');
    row(SHIELD_TACTIC).getChildByName('button:学习并装配').event('click');
    assert(!s.tactics.learned.includes(SHIELD_TACTIC));
    assert(badge(view.box.getChildByName('button:确认学习'), 'SpendConfirmActionHint'));
    s.tactics.learned.push(SHIELD_TACTIC);
    s.tactics.extraSlots = [null];
    assert(tacticActionReady(s));
    view.open(overview);
    assert(!slot(1).getChildByName('TacticSlotActionHint'));
    assertCellBadge(slot(2), 'TacticSlotActionHint');
    slot(2).event('click');
    assert.equal(view.current, overview);
    assert.equal(overview.index, 1);
    assert(!slot(2).getChildByName('TacticSlotActionHint'));
    assert(!row(DEFAULT_TACTIC).getChildByName('button:装配'));
    assert.equal(s.tactics.extraSlots[0],null);
    const equip = row(SHIELD_TACTIC).getChildByName('button:装配'), commands = [];
    assertCellBadge(equip.parent, 'TacticChoiceActionHint');
    view.send = command => commands.push(command);
    equip.event('click');
    assert.deepEqual(commands,[{type:'TACTIC_EQUIP',id:SHIELD_TACTIC,slot:1}]);
    assert.notEqual(view.current.type,'spendConfirm');
    s.tactics.extraSlots[0] = SHIELD_TACTIC;
    assert(!tacticActionReady(s));
    view.open(overview);
    assert(!slot(2).getChildByName('TacticSlotActionHint'));
    row(SHIELD_TACTIC).getChildByName('button:卸下').event('click');
    assert.deepEqual(commands.at(-1), {type:'TACTIC_CLEAR_SLOT',slot:1});
    s.tactics.extraSlots[0] = null;
    game.pause('SAVE_PENDING'); view.refresh();
    assert(!slot(2).getChildByName('TacticSlotActionHint'));
});

test('catch-up picks earlier eligible lessons and keeps the active step until it closes', () => {
    const { StarterGuide }=require(path.join(compiled,'view/StarterGuide.js'));
    const { game }=session(), view=panelView(game), layout={footerTop:920,safeTop:40,safeBottom:1160};
    const root=new Sprite().size(720,1200); view.ui.image=imageNode;
    const guide=new StarterGuide(game.guides.track('starter'),view.art,view.ui);root.addChild(guide.node);
    assert.equal(guide.nextEligible(10),1);
    guide.tick(1,layout,0);
    assert.equal(guide.nextEligible(10),1);
    guide.node.getChildByName('button:知道了').event('click');
    assert.equal(guide.nextEligible(10),2);
    assert.equal(game.guides.get('starter'),1);
});

test('Zhizhuo tips follow the current lessons and remember acknowledged steps',()=>{
    const { StarterGuide }=require(path.join(compiled,'view/StarterGuide.js'));
    const { STARTER_LESSONS }=require(path.join(compiled,'view/config/StarterGuideConfig.js'));
    const {game}=session(),view=panelView(game),records=new Map(),layout={footerTop:920,safeTop:40,safeBottom:1160};
    view.ui.image=imageNode;
    const root=new Sprite().size(720,1200),port={read:key=>records.get(key)??null,write:(key,value)=>records.set(key,value)};
    const attach=()=>{const guide=new StarterGuide(port,view.art,view.ui);root.addChild(guide.node);return guide;};
    const guide=attach();
    guide.tick(null,layout,0);assert(!guide.node.visible);assert.equal(records.size,0);
    guide.tick(6,layout,0);assert(!guide.node.visible);assert.equal(records.size,0);
    for(let wave=1;wave<=STARTER_LESSONS.length;wave++){
        guide.tick(wave,layout,0);
        assert(guide.node.visible && guide.node.mouseThrough);
        assert(guide.node.children.some(node=>node.text===STARTER_LESSONS[wave-1].text));
        assert(guide.node.y+guide.node.height<layout.footerTop);
        assert.equal(game.pauses.size,0);
        if(wave===1)guide.tick(wave,layout,9);
        else guide.node.getChildByName('button:知道了').event('click');
        guide.tick(wave,layout,0);assert(!guide.node.visible);
    }
    const reopened=attach();reopened.tick(1,layout,0);assert(!reopened.node.visible);
    records.clear();const migrated=attach();migrated.tick(3,layout,0);
    assert(migrated.node.children.some(node=>node.text===STARTER_LESSONS[2].text));
    migrated.tick(null,layout,0);assert(!migrated.node.visible);
    migrated.tick(4,layout,0);migrated.node.getChildByName('button:知道了').event('click');
    const acknowledged=attach();acknowledged.tick(4,layout,0);assert(!acknowledged.node.visible);
    assert(STARTER_LESSONS.every(lesson=>GUIDE_CHAPTERS[0].sections[0].body.includes(lesson.text)));
});

test('guide shade leaves a live target window and disappears with the guide',()=>{
    const { StarterGuide }=require(path.join(compiled,'view/StarterGuide.js'));
    const view=panelView(session().game),root=new Sprite().size(720,1200),layout={footerTop:960,safeTop:40,safeBottom:1160};
    const label=view.ui.label;
    view.ui.label=(...args)=>Object.assign(label(...args),{textHeight:71});
    const guide=new StarterGuide({read:()=>null,write(){}},view.art,view.ui),rects=[];
    root.addChild(guide.spotlight);root.addChild(guide.node);
    guide.spotlight.graphics.drawRect=(...args)=>rects.push(args);
    const target=new Sprite().pos(300,1020).size(120,110);
    target.visible=true;target.localToGlobal=point=>point.setTo(target.x+point.x,target.y+point.y);
    guide.tick(1,layout,0,target);
    assert(guide.spotlight.visible && !guide.spotlight.mouseEnabled);
    const title=guide.node.getChildByName('GuideTitle'), body=guide.node.getChildByName('ZhizhuoGuideBody');
    const portrait=guide.node.getChildByName('GuidePortrait'), button=guide.node.getChildByName('button:知道了');
    assert.equal(body.fontSize,36);
    assert.equal(body.align,'center');
    assert.equal((title.y+body.y+body.height)/2,portrait.y+portrait.height/2);
    assert.equal(button.x+button.width/2,guide.node.width/2);
    assert.equal(button.height,82);
    assert(body.y+body.height<button.y);
    assert.equal(title.y,guide.node.height-button.y-button.height);
    assert(guide.node.height<300);
    assert.deepEqual(rects.at(-1).slice(0,5),[292,1012,136,126,null]);
    target.y=650;
    guide.tick(1,layout,0,target);
    assert(guide.node.y+guide.node.height<target.y-8);
    target.y=400;
    guide.tick(1,layout,0,target);
    assert(guide.node.y>target.y+target.height+8 && guide.node.y+guide.node.height<=layout.safeBottom);
    target.visible=false;guide.tick(1,layout,0,target);
    assert(guide.node.visible && !guide.spotlight.visible);
    target.visible=true;guide.tick(1,layout,0,target);
    guide.tick(null,layout,0,target);
    assert(!guide.node.visible && !guide.spotlight.visible);
});


test('acknowledging a weak prompt remembers only its feature across reopening and village reload', () => {
    const { StarterGuide } = require(path.join(compiled, 'view/StarterGuide.js'));
    const { VillageGuides } = require(path.join(compiled, 'storage/VillageGuides.js'));
    const { game, values } = session(), view = panelView(game), root = new Sprite().size(720, 1200);
    const layout = { footerTop: 960, safeTop: 40, safeBottom: 1160 };
    view.ui.image = imageNode;
    const attach = (guides, name) => {
        const guide = new StarterGuide(guides.track(name), view.art, view.ui, [{ text: '去看看可操作的入口。' }]);
        root.addChild(guide.node);
        return guide;
    };
    const before = canonical(game.state), build = attach(game.guides, 'buildAction');
    build.follow('先点空塔位。', layout);
    assert(build.node.visible);
    assert(!build.node.getChildByName('button:跳过引导'));
    build.node.getChildByName('button:知道了').event('click');
    assert(!build.node.visible);
    assert.equal(game.guides.get('buildAction'), 1);
    assert.equal(game.guides.get('castAction'), 0);
    build.follow('核对费用，再确认建造。', layout);
    assert(!build.node.visible);
    const loaded = new VillageGuides({ read: key => values.get(key) ?? null, write: (key, value) => values.set(key, value) },
        () => game.saves.villageId);
    const resumed = attach(loaded, 'buildAction'), cast = attach(loaded, 'castAction');
    resumed.follow('先点空塔位。', layout);
    cast.follow('怪物已进塔的射程。', layout);
    assert(!resumed.node.visible);
    assert(cast.node.visible);
    assert.equal(canonical(game.state), before);
});

test('tower upgrade hints follow the initiating button and exact confirmation and disappear when unaffordable', () => {
    const {game} = session(), view = panelView(game);
    view.art.portraitId = person => person.id;
    view.ui.image = imageNode;
    const badge = (button, name) => button.getChildByName('buttonFace').getChildByName(name);
    const tower = {type:'tower', index:0};
    Object.assign(game.state, upgradeCost('TOWER', game.state.towers[0].level));
    const initialLevel = game.state.towers[0].level;
    view.open(tower);
    const upgrade = () => view.box.getChildByName('button:升级塔身');
    assert(badge(upgrade(), 'TowerUpgradeActionHint'));
    upgrade().event('click'); assert.equal(view.current.type, 'towerConfirm');
    const confirm = () => view.box.getChildByName('button:确认升级');
    assert(badge(confirm(), 'TowerConfirmActionHint'));
    confirm().event('click');
    assert.equal(game.state.towers[0].level, initialLevel + 1);
    view.open(tower);
    assert(!badge(upgrade(), 'TowerUpgradeActionHint'));
    upgrade().event('click');
    assert(!badge(confirm(), 'TowerConfirmActionHint'));
    assert(!confirm().handlers.click);
});

test('ammo actions stay in their cards and preserve the last visible row across upgrade and return', () => {
    const { game } = session(), view = panelView(game);
    const { TOWER_AMMO } = require(path.join(compiled, 'config/DefenseConfig.js'));
    const gameState = require(path.join(compiled, 'game/GameState.js')), owns = gameState.ownsTowerAmmo;
    const fixtures = Array.from({length: 21}, (_, i) => 'test_ammo_' + i);
    try {
        // Model a larger collection of unlocked types, retaining real starter types for swap and upgrade.
        const stone = TOWER_AMMO.STONE;
        gameState.ownsTowerAmmo = (s, kind) => fixtures.includes(kind) || owns(s, kind);
        for (const key of fixtures) {
            TOWER_AMMO[key] = { ...stone, name: key };
            game.state.ammoLevels[key] = 1;
        }
        delete TOWER_AMMO.STONE; TOWER_AMMO.STONE = stone;
        view.ui.image = imageNode;
        view.layout.safeBottom = 882;
        const menu = { type: 'towerAmmo', index: 0, id: 'ARROW', back: { type: 'tower', index: 0 } };
        view.open(menu);
        const list = () => view.box.getChildByName('ScrollList');
        const action = title => {
            const find = node => node.name === 'button:' + title ? node : node.children.map(find).find(Boolean);
            return find(view.box);
        };
        const labels = node => [node.text, ...node.children.flatMap(labels)];
        const compactHeight = view.box.height;
        assert(!labels(view.box).includes('换装预览'));
        assert(action('升级樱桃弹'));
        assert(list().maximum > 0 && view.box.height <= view.layout.safeBottom - view.layout.safeTop);
        list().setOffset(list().maximum);
        const offset = menu.scroll;
        list().content.children.at(-1).getChildByName('ammo:STONE').event('click');
        assert.equal(menu.id, 'STONE'); assert.equal(menu.scroll, offset);
        assert(view.box.height > compactHeight); assert(labels(view.box).includes('换装预览'));
        assert.equal(action('装备核桃弹').parent.name, 'ammo:STONE');
        assert(action('装备核桃弹').y + action('装备核桃弹').height < action('装备核桃弹').parent.height);
        action('升级核桃弹').event('click'); assert.equal(view.current.type, 'ammoUpgrade');
        action('取消').event('click'); assert.equal(view.current, menu); assert.equal(list().offset, offset);
        const {coins} = game.state;
        action('装备核桃弹').event('click'); assert.equal(game.state.towers[0].kind, 'STONE');
        assert.equal(game.state.coins, coins);
    } finally {
        gameState.ownsTowerAmmo = owns;
        for (const key of fixtures) delete TOWER_AMMO[key];
        // Restore insertion order for later tests.
        const ice = TOWER_AMMO.SLOW; delete TOWER_AMMO.SLOW; TOWER_AMMO.SLOW = ice;
    }
});

test('an automatic marriage appears in the read-only family list with both portraits', () => {
    const {game}=session(), view=panelView(game);
    view.ui.image=imageNode;view.art.portraitId=q=>q.id;game.changed=()=>view.refresh();
    const [,,first,second,a,b]=game.state.people;
    game.command({type:'FAMILY',a:first.id,b:second.id});
    view.open({type:'families'});
    view.box.getChildByName('FamilyMarriageAction').getChildByName('button:安排成家').event('click');
    const family=game.state.families.at(-1);
    const nodes=node=>[node,...node.children.flatMap(nodes)];
    const card=nodes(view.box).find(n=>n.name===`family:${family.id}`);
    assert.deepEqual(family.partners,[a.id,b.id]);
    assert(card);
    for(const resident of [a,b]){
        assert(nodes(card).some(n=>n.name===resident.id));
        assert(nodes(card).some(n=>n.text?.includes(resident.name)));
    }
});

test('regular full-house visits preserve the arrival clock, random draws, IDs after calendar removal', () => {
    const {finishNight} = require(path.join(compiled,'game/VillageRules.js'));
    for (const day of [4,12]) {
        const full = createGame(121);
        full.day = day; full.completed = day-1; full.legacy.bestNight = day-1;
        for (const p of full.people.slice(4)) full.people.push({...p,id:'1:'+full.nextPerson++,job:'WAITING'});
        const spare = JSON.parse(JSON.stringify(full)); spare.houses++;
        for (const state of [full,spare]) {
            applyCommand(state,{type:'NIGHT'}); finishNight(state,state.gate,state.towers.map(t=>t.operator));
        }
        assert.equal(spare.choices[0].kind,'TRAVELER');
        assert.deepEqual(full.choices,spare.choices.slice(1));
        assert.equal(full.choices.length,0);
        assert.deepEqual([full.rng,full.nextPerson,full.lastTraveler],[spare.rng,spare.nextPerson,day]);
        assert.equal(spare.lastTraveler,day);
        assert.match(full.summary,/有旅人经过，村中客满/);
        assert.doesNotMatch(spare.summary,/客满/);
        // 模拟上一候选版已保存的清晨。重复读档和自动进入白天均不得重复记入来访。
        const {game} = session(); spare.houses = full.houses;
        game.saves.prepare(spare); game.saves.commit(); game.load();
        assert.deepEqual(game.state.choices,full.choices);
        assert.equal(game.state.summary,full.summary);
        game.load(); assert.equal(game.state.phase,'DAY');
        assert.equal(game.state.summary,full.summary);
    }
});

test('backpack grid keeps inventory and confirmation tied to the selected item', () => {
    const {game} = session(), view = panelView(game);
    learnPatrol(game.state);
    view.ui.image = imageNode;
    view.art.portraitId = () => 'portrait';
    game.state.legacy.bestNight = 13;
    const bag = {type:'backpack'};
    const contents = () => view.box.getChildByName('ScrollList').content;
    const row = id => contents().getChildByName('BackpackItem:' + id);
    const detail = id => contents().getChildByName('BackpackDetail:' + id);
    const use = id => detail(id).getChildByName('button:使用');
    const badge = (button, name) => button.getChildByName('buttonFace').getChildByName(name);
    const { itemActionHints } = require(path.join(compiled, 'view/panels/ItemPanels.js'));
    const { ICE_AMMO_OFFER } = require(path.join(compiled, 'config/ShopConfig.js'));
    const hasText = (node, text) => node.children.some(child => child.text?.includes(text));
    game.villageItems.saveItems({liang_essence:2, patrol_ration:2, liang_indulgence:1, future_item:1});
    view.open(bag);
    assert(itemActionHints(game,game.state,false).backpack);
    assert(!itemActionHints(game,game.state,true).backpack);
    assert(row('liang_indulgence').getChildByName('BackpackUseHint'));
    assert.equal(row('liang_indulgence').y, row('liang_essence').y);
    assert.notEqual(row('future_item').y, row('liang_essence').y);
    row('future_item').event('click');
    assert(hasText(detail('future_item'), '库存已保留'));
    assert(!use('future_item'));
    row('liang_indulgence').event('click');
    use('liang_indulgence').event('click');
    assert.equal(view.current.type, 'spendConfirm');
    assert.equal(game.state.patrol.radiusReady, undefined);
    assert.equal(game.villageItems.backpack().items.liang_indulgence, 1);
    view.box.getChildByName('button:取消').event('click');
    assert.equal(view.current, bag);
    use('liang_indulgence').event('click');
    const confirm = view.box.getChildByName('button:确认使用');
    confirm.event('click');
    confirm.event('click');
    assert.equal(game.state.patrol.radiusReady, true);
    assert.equal(game.state.patrol.rationReady, undefined);
    view.refresh();
    assert.equal(row('liang_indulgence'), undefined);
    row('patrol_ration').event('click');
    use('patrol_ration').event('click');
    view.box.getChildByName('button:确认使用').event('click');
    view.refresh();
    assert(hasText(row('patrol_ration'), '×1'));
    assert(hasText(detail('patrol_ration'), '已获鼓舞'));
    assert(!use('patrol_ration').handlers.click);
    assert(!badge(use('patrol_ration'), 'BackpackUseHint'));
    row('liang_essence').event('click');
    assert.equal(view.current, bag);
    const chosen = contents().children.find(child=>child.name.startsWith('EssenceTarget:')).getChildByName('button:使用');
    assertCellBadge(chosen.parent, 'EssenceSelectHint');
    chosen.event('click');
    assert.equal(view.current.type, 'essenceConfirm');
    assert(badge(view.box.getChildByName('button:确认使用'), 'EssenceConfirmHint'));
    assert.equal(game.villageItems.backpack().items.liang_essence, 2);
    view.box.getChildByName('button:取消').event('click');
    assert.equal(view.current, bag);
    for (const p of game.state.people) p.retirementDelayUses = 3;
    view.refresh();
    assert(!contents().children.some(child=>child.name.startsWith('EssenceTarget:')));
    assert(!itemActionHints(game,game.state,false).backpack);
    assert(hasText(detail('liang_essence'), '没有可使用的英雄或村民'));
    game.villageItems.saveItems({});
    view.refresh();
    assert.equal(contents().children.filter(n => n.name === 'BackpackEmptySlot').length, 9);
    assert.equal(view.box.getChildByName('ScrollList').maximum, 0);
});

test('backpack grid keeps empty slots inert and single sale separate from all loot', () => {
    const {game} = session(), view = panelView(game);
    const {BATTLE_LOOT, BATTLE_LOOT_ITEMS} = require(path.join(compiled, 'config/BattleLootConfig'));
    view.ui.image = imageNode;
    game.state.legacy.bestNight = 13;
    game.villageItems.saveItems({gate_kit:1});
    const bag = {type:'backpack',id:'gate_kit'};
    view.open(bag);
    const tab = name => view.box.getChildByName(name).event('click');
    const list = () => view.box.getChildByName('BackpackLootList');
    const cells = () => list().content.children.flatMap(row => row.children);
    const footer = () => view.box.getChildByName('BackpackLootTotal');
    const click = id => cells().find(tile => tile.name === 'BackpackLoot:'+id).event('click');
    tab('BackpackLootTab');
    assert.equal(list().maximum,0);
    assert.equal(cells().length,9);
    assert(cells().every(tile => tile.name === 'BackpackEmptySlot' && !tile.handlers.click));
    assert(!footer());
    const ids = Object.keys(BATTLE_LOOT_ITEMS).map(key => 'Hero:zhizhuo/'+key);
    const before = game.state.coins;
    game.state.battleLoot = Object.fromEntries(ids.map(id => [id,1]));
    view.refresh();
    assert(!footer().getChildByName('SellBattleLoot').handlers.click);
    assert.equal(list().content.children[0].numChildren,3);
    assert(list().maximum > 0);
    list().setOffset(list().maximum);
    const last = ids.at(-1);
    click(last);
    assert.equal(game.state.coins,before);
    assert.equal(bag.id,'gate_kit');
    tab('BackpackItemsTab');
    assert(view.box.getChildByName('ScrollList').content.getChildByName('BackpackDetail:gate_kit'));
    tab('BackpackLootTab');
    footer().getChildByName('SellBattleLoot:'+last).event('click');
    view.refresh();
    assert.equal(game.state.coins,before+BATTLE_LOOT.saleCoins);
    assert.equal(game.state.battleLoot[last],undefined);
    assert(!bag.lootId && !footer().getChildByName('SellBattleLoot').handlers.click);
    footer().getChildByName('SellAllBattleLoot').event('click');
    view.refresh();
    assert.equal(game.state.coins,before+ids.length*BATTLE_LOOT.saleCoins);
    assert(!footer() && !game.state.battleLoot);
    assert.equal(list().maximum,0);
    assert.equal(bag.lootScroll,0);
    assert.equal(cells().length,9);
});

test('ice ammo stays out of tower inventory until the shop purchase, then equips for free', () => {
    const {game} = session(), view = panelView(game), s = game.state;
    const { itemActionHints } = require(path.join(compiled, 'view/panels/ItemPanels.js'));
    const { ICE_AMMO_OFFER, ITEMS } = require(path.join(compiled, 'config/ShopConfig.js'));
    assert.equal(s.completed, 0); s.coins = ICE_AMMO_OFFER.coins;
    view.ui.image = imageNode;
    const openAmmo = () => view.open({type:'towerAmmo', id:'ARROW', index:0, back:{type:'tower', index:0}});
    const entry = kind => view.box.getChildByName('ScrollList').content.children.map(row => row.getChildByName('ammo:'+kind)).find(Boolean);
    openAmmo();
    assert(entry('ARROW') && entry('STONE'));
    assert(!entry('SLOW'));
    assert(itemActionHints(game,s,false).shop);
    assert(!itemActionHints(game,s,true).shop);
    const shop = {type:'shop'};
    view.open(shop);
    const rows = () => view.box.getChildByName('ScrollList');
    const tab = title => view.box.getChildByName('button:' + title);
    const tabBadge = title => tab(title).getChildByName('buttonFace').getChildByName('ShopTabActionHint');
    assert.deepEqual(rows().content.children.map(row => row.name), ['ShopProduct:liang_essence','ShopProduct:patrol_ration','ShopProduct:liang_indulgence']);
    for (const row of rows().content.children) {
        const id = row.name.split(':')[1];
        const description = row.getChildByName('ShopProductEffect');
        assert(description.text.startsWith(ITEMS[id].description));
        assert(description.y + description.height <= row.getChildByName('button:购买').y);
    }
    assert(tabBadge('弹药') && !tabBadge('消耗品'));
    const safeBottom = view.layout.safeBottom;
    view.layout.safeBottom = 620;
    view.refresh();
    rows().setOffset(40);
    tab('弹药').event('click');
    assert.equal(rows().offset, 0);
    assert(!tabBadge('弹药'));
    tab('消耗品').event('click');
    assert.equal(rows().offset, 40);
    view.layout.safeBottom = safeBottom;
    tab('弹药').event('click');
    assert.deepEqual(rows().content.children.map(row => row.name), ['ShopProduct:ice_ammo', 'ShopProduct:bamboo_ammo', 'ShopProduct:pea_ammo', 'ShopProduct:starfruit_ammo']);
    rows().setOffset(rows().maximum);
    assert(rows().content.getChildByName('ShopProduct:popcorn_ammo'));
    rows().setOffset(0);
    const hasText = (node, text) => node.text === text || node.children.some(child => hasText(child, text));
    const effect = ITEMS.ice_ammo.description;
    const offer = view.box.getChildByName('ScrollList').content.getChildByName('ShopProduct:ice_ammo');
    const purchase = offer.getChildByName('button:补给 10 场');
    assert(offer.height - purchase.y - purchase.height >= 18);
    const offerCopy = offer.getChildByName('ShopProductEffect');
    assert(offerCopy.y + offerCopy.height <= purchase.y);
    assertCellBadge(offer, 'ShopOfferHint');
    assert(hasText(offer, effect));
    purchase.event('click');
    assert.equal(view.current.type, 'itemOffer');
    assert.equal(game.state.coins, ICE_AMMO_OFFER.coins);
    assert(!game.state.iceAmmoUnlocked);
    assert(hasText(view.box, '补给 10 场？\n同种弹药全村共享，每场首次开火扣 1 场。'));
    assert(!view.box.children.some(child => child.getChildByName(ITEMS.ice_ammo.icon)));
    const cost = view.box.getChildByName('ShopOfferPrice');
    const readout = cost.getChildByName('readout:icon_coin');
    const coin = readout.getChildByName('readoutIcon'), amount = readout.getChildByName('readoutText');
    assert.equal((coin.x + amount.x + amount.width) / 2 + readout.x, cost.width / 2);
    view.box.getChildByName('PanelBack').event('click');
    assert.equal(view.current, shop);
    assert.equal(rows().content.children[0].name, 'ShopProduct:ice_ammo');
    rows().content.children[0].getChildByName('button:补给 10 场').event('click');
    const confirm = view.box.getChildByName('button:确认补给');
    assert(confirm.y + confirm.height < view.box.height);
    assert(!confirm.getChildByName('buttonFace').getChildByName('ShopBuyHint'));
    assert(!view.box.children.some(child => child.getChildByName('ShopBuyHint')));
    confirm.event('click');
    assert(game.state.iceAmmoUnlocked);
    assert.equal(game.state.ammoSupply.SLOW, 10);
    assert(!itemActionHints(game, game.state, false).shop, 'the remaining balance cannot cover the opening pull');
    assert.equal(game.state.coins, 0);
    openAmmo();
    assertCellBadge(entry('SLOW'), 'AmmoEquipActionHint');
    assert(!entry('SLOW').getChildByName('buttonFace').getChildByName('AmmoTileActionHint'));
    entry('SLOW').event('click');
    const action = entry('SLOW').getChildByName('button:装备秋葵弹');
    assertCellBadge(action.parent, 'AmmoEquipActionHint');
    action.event('click');
    assert.equal(game.state.towers[0].kind, 'SLOW');
    assert.equal(game.state.coins, 0);
    game.state.phase = 'NIGHT';
    openAmmo();
    assert(entry('SLOW'));
    assert.equal(entry('ARROW').getChildByName('button:装备樱桃弹'), undefined);
    assert.equal(entry('ARROW').getChildByName('button:升级樱桃弹'), undefined);
});

test('traveler ability detail preserves the pending invitation, with a badge on Join only when housing is available', () => {
    const {game,values} = session(), view = panelView(game), s = game.state;
    const { drawSessionPanel } = require(path.join(compiled, 'view/panels/SessionPanels.js'));
    const { capacity } = require(path.join(compiled, 'game/VillageRules.js'));
    view.ui.image = imageNode; view.art.portraitId = () => 'portrait';
    const traveler = {...s.people[0], id:'1:70', name:'来客', quality:'ELITE', traits:['trait_strong','trait_crafty']};
    s.phase = 'DAWN'; s.choices = [{kind:'TRAVELER', person:traveler}];
    const before = canonical(s), saved = canonical([...values]);
    drawSessionPanel(view,s,690);
    const welcome = view.box.getChildByName('button:欢迎加入');
    assert(welcome.getChildByName('buttonFace').getChildByName('TravelerAcceptHint'));
    view.box.getChildByName('button:能力详情').event('click');
    drawSessionPanel(view,s,690);
    assert(view.box.getChildByName('Traveler:details'));
    assert.equal(view.box.getChildByName('Traveler:profile'),undefined);
    view.box.getChildByName('button:品质').event('click');
    drawSessionPanel(view,s,690);
    assert(view.box.getChildByName('Traveler:quality'));
    assert(view.box.getChildByName('button:欢迎加入'));
    view.box.getChildByName('button:收起详情').event('click');
    drawSessionPanel(view,s,690);
    assert(!view.box.getChildByName('Traveler:details'));
    assert.equal(canonical(s),before); assert.equal(canonical([...values]),saved);
    while (s.people.length < capacity(s)) s.people.push({...traveler});
    drawSessionPanel(view,s,690);
    assert(!view.box.getChildByName('button:欢迎加入').handlers.click);
});

test('daily tasks show victory conditions and mark only a usable item claim', () => {
    const {game} = session(), view = panelView(game), s = game.state;
    view.ui.image = imageNode;
    s.legacy.bestNight = 13;
    s.dailyTasks = {date:game.taskDate, tasks:[
        {kind:'win', goal:2, progress:2, reward:'gate_kit', claimed:false},
        {kind:'gateHealth', goal:70, progress:0, reward:'patrol_ration', claimed:false},
        {kind:'sewCoins', goal:8, progress:5, reward:'liang_indulgence', claimed:false}
    ]};
    view.open({type:'dailyTasks'});
    const win = () => view.box.getChildByName('DailyTask:win');
    assertCellBadge(win(), 'ClaimRewardHint');
    assert(view.box.getChildByName('DailyTask:gateHealth').children.some(n=>n.text==='守胜 · 耐久 ≥ 70%'));
    assert(win().getChildByName('button:领取'));
    assert(!view.box.getChildByName('DailyTask:gateHealth').getChildByName('button:领取'));
    for (const [kind, expected] of [['win', '2/2'], ['gateHealth', '0/1'], ['sewCoins', '5/8']]) {
        const card = view.box.getChildByName('DailyTask:' + kind);
        const area = card.getChildByName('TaskProgress');
        const progress = kind === 'sewCoins' ? area.getChildByName('readoutText') : area;
        assert.equal(progress.text, expected);
        assert.equal(progress.valign, 'middle');
        if (kind === 'sewCoins') {
            const coin = area.getChildByName('TaskProgressCoin');
            assert(coin.x + coin.width < progress.x);
            assert.equal(coin.y + coin.height / 2, progress.y + progress.height / 2);
        } else assert.equal(progress.align, 'center');
        assert(progress.height >= 36);
        for (const key of ['TaskTitle', 'TaskCondition', ...(kind === 'sewCoins' ? [] : ['TaskProgress'])]) {
            const node = card.getChildByName(key);
            if (!node) continue;
            assert.equal(node.align, 'center');
            assert.equal(node.x + node.width / 2, card.width / 2);
        }
        const icon = card.getChildByName('TaskRewardIcon'), reward = card.getChildByName('TaskRewardName');
        assert(reward.y - icon.y - icon.height >= 12);
    }
    view.layout.safeBottom = 540;
    view.refresh();
    const list = view.box.getChildByName('ScrollList');
    assert(list.content.getChildByName('DailyTask:gateHealth'));
    assert(view.box.height <= view.layout.safeBottom - view.layout.safeTop);
    assert(view.box.children.some(node=>node.text==='每天 00:00 刷新'));
});

test('gate tutorial records only a committed repair, even after another item and a save retry', () => {
    const { prepareTestOpening } = require(path.join(compiled, 'game/TestTools.js'));
    const { game } = session();
    prepareTestOpening(game.state);
    game.state.gate = 70;
    game.villageItems.saveItems({ gate_kit: 1, patrol_ration: 1 });
    game.usePatrolItem('patrol_ration');
    assert.equal(game.state.gate, 70);
    assert.equal(game.villageItems.backpack().items.gate_kit, 1);
    assert.equal(game.guides.get('gateKitAction'), 0);
    const commit = game.saves.commit;
    game.saves.commit = () => { throw Error('interrupted'); };
    game.useGateKit();
    assert.equal(game.guides.get('gateKitAction'), 0);
    assert.equal(game.state.gate, 70);
    game.saves.commit = commit;
    game.retry();
    assert.equal(game.guides.get('gateKitAction'), 1);
    assert.equal(game.state.gate, 110);
    game.load();
    assert.equal(game.guides.get('gateKitAction'), 1);
});

test('slot suggestions need a spare tactic and prefer a vacancy without blocking advance purchases', () => {
    const { prepareTestOpening, setTestWave } = require(path.join(compiled, 'game/TestTools.js'));
    const { GROUP_CHAT_TACTIC } = require(path.join(compiled, 'config/TacticConfig.js'));
    const { nextTacticSlotReady, slotUnavailableReason } = require(path.join(compiled, 'game/Tactics.js'));
    const s = createGame(42);
    prepareTestOpening(s);
    setTestWave(s, TACTIC_SLOTS[1].unlockWaves + 1);
    s.coins = TACTIC_SLOTS[0].coins + TACTIC_SLOTS[1].coins;
    assert.equal(nextTacticSlotReady(s), false);
    assert.equal(slotUnavailableReason(s, 1), null);
    s.tactics.learned.push(GROUP_CHAT_TACTIC);
    assert.equal(nextTacticSlotReady(s), true);
    applyCommand(s, { type: 'TACTIC_UNLOCK_SLOT', slot: 1 });
    assert.equal(nextTacticSlotReady(s), false);
    assert.equal(slotUnavailableReason(s, 2), null);
    applyCommand(s, { type: 'TACTIC_EQUIP', id: GROUP_CHAT_TACTIC, slot: 1 });
    assert.equal(nextTacticSlotReady(s), false);
});

test('hero lifespan stays readable across frames and reopening after an interrupted lesson', () => {
    const { StarterGuide } = require(path.join(compiled, 'view/StarterGuide.js'));
    const { game } = session(), view = panelView(game), root = new Sprite().size(720, 1200);
    const layout = { footerTop: 960, safeTop: 40, safeBottom: 1160 };
    view.ui.image = imageNode;
    const guide = new StarterGuide(game.guides.track('heroLifespan'), view.art, view.ui, [{ text: '英雄寿命' }]);
    root.addChild(guide.node);
    for (let i = 0; i < 40; i++) guide.tick(guide.nextEligible(1), layout, .04);
    assert(guide.node.visible);
    assert.equal(game.guides.get('heroLifespan'), 0);
    guide.tick(null, layout, 0);
    assert(!guide.node.visible);
    guide.tick(guide.nextEligible(1), layout, 1);
    assert(guide.node.visible);
    guide.tick(guide.nextEligible(1), layout, 8);
    assert(!guide.node.visible);
    assert.equal(game.guides.get('heroLifespan'), 1);
});

test('first cast is taught next to the button without replacing enemy counts or covering the throw', () => {
    const { NightControls } = require(path.join(compiled, 'view/NightControls.js'));
    const { prepareTestOpening } = require(path.join(compiled, 'game/TestTools.js'));
    const { game } = session(), view = panelView(game);
    prepareTestOpening(game.state);
    view.ui.image = imageNode;
    game.command({ type: 'NIGHT' });
    const controls = new NightControls(game, view.ui, view, () => {});
    const hint = controls.node.getChildByName('button:全塔加班').getChildByName('FirstCastHint');
    while (!game.battle.towerHasFired && game.battle.tick < 500) game.update(RULE.step);
    controls.update();
    assert(hint.visible && hint.getChildByName('FirstCastRing').visible);
    assert.match(controls.node.getChildByName('NightStatus').text, /^场上 /);
    game.pause('USER');
    controls.update();
    assert(!hint.visible);
    game.resume('USER');
    game.bell();
    controls.update();
    assert(!hint.visible);
    assert.equal(game.guides.get('castAction'), 1);
});
