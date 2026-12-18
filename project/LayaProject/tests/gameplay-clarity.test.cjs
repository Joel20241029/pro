const { test } = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const compiled = process.env.DAIDAI_TEST_BUILD;
if (!compiled) throw new Error('Set DAIDAI_TEST_BUILD to the compiled project under Downloads');
const { RULE, TOWERS, PADS } = require(path.join(compiled, 'game/GameConfig.js'));
const { NIGHT_PACE } = require(path.join(compiled, 'config/RuleConfig.js'));
const { FIXED_NIGHT, TOWER_BUILD_COINS } = require(path.join(compiled, 'config/DefenseConfig.js'));
const { DEFAULT_TACTIC, TACTIC_SLOTS, tacticCooldownTicks, tacticDefinition } = require(path.join(compiled, 'config/TacticConfig.js'));
const { createGame, applyCommand } = require(path.join(compiled, 'game/VillageRules.js'));
const { BattleSimulation, pointAt, PATH_LENGTH } = require(path.join(compiled, 'game/BattleSimulation.js'));
const { GameSession } = require(path.join(compiled, 'game/GameSession.js'));
const { revealHeroEffects } = require(path.join(compiled, 'game/HeroCollection.js'));
const { SaveStore, canonical } = require(path.join(compiled, 'storage/SaveStore.js'));
const { upgradeCost, upgradeUnavailableReason } = require(path.join(compiled, 'game/Growth.js'));
const { grantTestHero, prepareTestOpening } = require(path.join(compiled, 'game/TestTools.js'));
const { learnPatrol } = require('./helpers/patrol-skills.cjs');

function session() {
    const values = new Map(), store = new SaveStore({ read: k => values.get(k) ?? null, write: (k, v) => values.set(k, v) });
    const game = new GameSession(store); game.load(); game.newVillage();
    return { game, values };
}

test('defense recaps keep the two pawnshop amounts separate without rewriting a save', () => {
    const { displayVillageSummary, splitCoinRecap } = require(path.join(compiled, 'view/ViewText.js'));
    const state = createGame(7);
    const saved = '守村成功！明波当铺结算，获得 12 尔币，扣除 3 尔币。';
    state.summary = saved;
    assert.deepEqual(splitCoinRecap(displayVillageSummary(state)), {
        text: '守村成功！明波当铺结算。', amounts: ['获得 12', '扣除 3']
    });
    assert.equal(state.summary, saved);
});
// Keep a real simulation alive past the duration without relying on a particular generated wave.
function longBattle(s = createGame(7)) {
    s.tactics.learned = [DEFAULT_TACTIC]; s.tactics.equipped = DEFAULT_TACTIC;
    applyCommand(s, { type: 'NIGHT' });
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

test('18 combat seconds use the current battle pace for any saved speed', () => {
    for (const savedSpeed of [RULE.legacySlowSpeed, RULE.battleSpeed]) {
        const { game } = session(); prepareTestOpening(game.state); game.command({ type: 'NIGHT' });
        game.state.settings.speed = savedSpeed;
        const b = game.battle; b.base.wave.entries = [{ tick: RULE.bellTicks * 10, kind: 'enemy_raider' }]; game.bell();
        const frames = RULE.bellTicks / NIGHT_PACE.normal;
        for (let i = 0; i < frames - 1; i++) game.update(RULE.step);
        assert.equal(b.bellTicks, Math.ceil(NIGHT_PACE.normal)); game.update(RULE.step);
        assert.equal(b.bellTicks, 0); assert.equal(b.tick, RULE.bellTicks); assert.equal(frames * RULE.step, 7.5);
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

test('every pause freezes bell and attacks; paused frames retain charge and duration', () => {
    const { game } = session(); prepareTestOpening(game.state); game.command({ type: 'NIGHT' }); game.bell(); game.update(.1);
    const b = game.battle, tick = b.tick, remaining = b.bellTicks;
    for (const reason of ['USER', 'CHOICE', 'BACKGROUND', 'WAIT_RESUME', 'SAVE_PENDING', 'DISABLED']) {
        game.pause(reason); game.update(20); game.bell(); assert.equal(b.tick, tick); assert.equal(b.bellTicks, remaining); game.resume(reason);
    }
    game.pause('CHOICE'); const charge = b.charge.slice();
    game.update(1); assert.deepEqual(b.charge, charge); assert.equal(b.bellTicks, remaining);
    game.resume('CHOICE'); game.update(RULE.step); assert.equal(b.bellTicks, remaining - Math.floor(NIGHT_PACE.normal));
});

test('bell increases actual fire rate by 50%, damage stays unchanged', () => {
    const results = [];
    for (const bell of [false, true]) {
        const s = createGame(7);
        const { WAVE_RHYTHM } = require(path.join(compiled, 'config/DefenseConfig.js'));
        const { generateWave } = require(path.join(compiled, 'game/WaveGenerator.js'));
        s.wave = generateWave(s, WAVE_RHYTHM.fixed);
        const b = longBattle(s); b.base.towers.slice(1).forEach(t => { t.kind = null; t.level = 0; });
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
        assert.equal(100000 - enemy.hp, shots * require(path.join(compiled, "game/TowerStats.js")).towerStats(s, "ARROW", 1).damage); results.push(shots);
    }
    assert(results[1] > results[0]);
});

test('population help distinguishes the wallet, pending pay, automatic aging and expandable housing', () => {
    const chapter = GUIDE_CHAPTERS.find(c => c.title === '村民');
    const text = chapter.sections.map(s => s.body).join('');
    for (const term of ['一键领取', '直接关闭', '生活费', '老人', '扩建', '孩子']) assert(text.includes(term));
    assert.doesNotMatch(text, /电子厂|驻守|安排成家|人口上限/);
});

test('upgrade preview, transaction and display use the same coin requirement', () => {
    const s = createGame(3), cost = upgradeCost('GATE', s.gateLevel);
    s.coins = cost.coins - 1;
    assert.equal(upgradeUnavailableReason(s, cost), '还缺 1 尔币');
    const before = canonical(s);
    assert.throws(() => applyCommand(s, { type: 'BUILD', kind: 'GATE' }), { message: upgradeUnavailableReason(s, cost) });
    assert.equal(canonical(s), before);
    s.coins = cost.coins;
    assert.equal(upgradeUnavailableReason(s, cost), null);
    applyCommand(s, { type: 'BUILD', kind: 'GATE' });
    assert.equal(s.gateLevel, 2); assert.equal(s.coins, 0);
});

// Display-list test doubles verify interaction and scroll bounds, not native font measurements.
class Sprite {
    constructor() { this.visible = true; this.name = ''; this.children = []; this.handlers = {}; this.graphics = { drawRect() {}, drawCircle() {}, drawCurves() {}, drawEllipse() {}, drawLine() {}, drawLines() {}, drawPath() {}, drawRoundRect() {}, drawPoly() {}, clear() {} }; }
    pos(x, y) { this.x = x; this.y = y; return this; }
    size(w, h) { this.width = w; this.height = h; return this; }
    scale(x,y) { this.scaleX=x; this.scaleY=y; return this; }
    pivot(x,y) { this.pivotX=x; this.pivotY=y; return this; }
    addChild(n) { this.children.push(n); n.parent = this; return n; }
    removeSelf() { this.parent.children.splice(this.parent.children.indexOf(this), 1); this.parent = null; return this; }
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
        this.box = new Sprite().addChild(new Sprite()).size(size.width, size.height);
        return this.box;
    } });
    ui.label = (parent, text, x, y, w, font, color, bold, h) => {
        const node = new Sprite().pos(x, y).size(w, h); node.text = text; node.fontSize = font; node.textHeight = 200; node.textWidth = text.replace(/<[^>]*>/g, '').length * (font || 28); parent.addChild(node); return node;
    };
    return view;
}
function imageNode(parent, id, x, y, width, height = width) {
    const node = new Sprite().pos(x, y).size(width, height); node.name = id; node.assetId = id;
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

test('training opens directly, confirms once and returns to preparation', () => {
    const { game } = session(), view = preparationView(game);
    const nodes = node => [node, ...node.children.flatMap(nodes)];
    const find = name => nodes(view.box).find(n => n.name === name);
    view.ui.image = imageNode;
    game.changed = () => view.refresh();
    const state = learnPatrol(game.state);
    state.coins = 0;
    const before = canonical(state);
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

test('spin training fits a short screen with the base radius and stars in place', () => {
    const { game } = session(), view = panelView(game);
    learnPatrol(game.state);
    view.ui.image = imageNode;
    game.changed = () => view.refresh();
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
    assert.match(copy(), /飞速旋转/);
    assert(find('PatrolTrainingYard') && find('HeroCardProgress'));
    assert(!copy().includes('自动出战') && view.help[0].body.includes('不占战技槽'));
    const flyer = find('PatrolPreviewFlyer'), initialY = flyer.y, snapshot = canonical(game.state);
    house.patrolPreview(1.54);
    assert(flyer.y < initialY && flyer.rotation > 0);
    house.patrolPreview(2.06);
    assert.equal(flyer.y, initialY);
    assert.equal(canonical(game.state), snapshot);
    assert.match(copy(), /伤害.*间隔.*半径/);
    assert.doesNotMatch(copy(), /连发|弹仓|射速|补弹/);
    assert(!find('PatrolSkillEquip:spin') && !find('PatrolMode:rapid'));
    assert(find('PatrolSkillActionHint'));
    const { coins } = game.state, initial = game.state.patrol.skillCards.skills.spin.stars;
    find('PatrolSkillUpgrade:spin').event('click');
    assert.equal(view.current, house);
    assert.equal(game.state.patrol.skillCards.skills.spin.stars, initial + 1);
    assert.equal(game.state.coins, coins);
    assert.match(copy(), /半径 114/);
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
    assert.match(copy(), /半径 114/);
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
    prepareTestOpening(game.state); draw(); assert(hud.node.getChildByName('button:村民'));
    game.command({type:'NIGHT'});
    const entries = game.battle.base.wave.entries;
    game.battle.base.wave.entries = [{tick:RULE.bellTicks*10,kind:'enemy_raider'}];
    const controls = () => hud.node.getChildByName('NightControls');
    const button = name => controls().getChildByName('button:'+name);
    const heartFace = () => button('全塔加班').getChildByName('buttonFace');
    assert.deepEqual(controls().children.filter(n => n.name.startsWith('button:')).map(n => n.name), ['button:退出','button:暂停','button:全塔加班']);
    for(const name of ['村民','淡紫儿','英雄']) assert.equal(hud.node.getChildByName('button:'+name),undefined);
    assert.equal(heartFace().getChildByName('HeartState').text, '就绪');
    button('全塔加班').event('click'); assert.equal(game.battle.usesLeftFor(game.battle.tactic), null);
    assert.equal(heartFace().getChildByName('HeartState').text,'生效 8秒');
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
    hud.update(); assert.equal(heartFace().getChildByName('HeartState').text, `冷却 ${Math.ceil(game.battle.tacticCooldownTicks * RULE.step / NIGHT_PACE.normal)}秒`);
    assert.equal(button('全塔加班').mouseEnabled,false); assert.equal(heartFace().getChildByName('buttonSkin').filters.length,1);
    while (game.battle.tacticCooldownTicks) game.update(RULE.step);
    hud.update(); assert.equal(heartFace().getChildByName('HeartState').text, '就绪');
    button('全塔加班').event('click'); assert.equal(game.battle.usesLeftFor(game.battle.tactic), null);
    while (game.battle.bellTicks) game.update(RULE.step);
    hud.update(); assert.equal(heartFace().getChildByName('HeartState').text, `冷却 ${Math.ceil(game.battle.tacticCooldownTicks * RULE.step / NIGHT_PACE.normal)}秒`);
    game.battle.base.wave.entries = entries;
    game.pause('CHOICE'); game.abandonNight(); game.resume('CHOICE');
    assert.equal(game.state.phase, 'DAY');
    assert.equal(hud.node.getChildByName('NightControls'),undefined);
    for(const name of ['村民','淡紫儿','英雄']) assert(hud.node.getChildByName('button:'+name));
});

test('night footer centers equipped skills with exit and pause stacked on the right', () => {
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
            assert.equal(exit.x, pause.x);
            assert(exit.y + exit.height < pause.y);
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
    prepareTestOpening(game.state); game.command({type:'NIGHT'}); game.pause('USER');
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
    game.state.towers[id]={kind:'ARROW',level:1};hud.clear();hud.draw(game.state,layout,{pads:PADS},anchors);hud.advance(.1);
    assert.equal(hud.node.getChildByName(`BuildTowerHint:${id}`),undefined);
});
test('both outcomes leave the village HUD free of the terminal recap', () => {
    const { finishNight } = require(path.join(compiled, 'game/VillageRules.js'));
    const layout = { mapTop: 280, footerTop: 980, gateY: 680, height: 1280, safeTop: 0, dateY: 42, resourcesY: 124 };
    const anchors = { towerAnchor: i => PADS[i], gateAnchor: () => ({ x: 360, y: 680 }) };
    for (const outcome of ['WIN', 'LOSE']) {
        const { game } = session(), view = panelView(game);
        view.ui.image = imageNode;
        const hud = new GameHud(game, view.art, view.ui, view, () => {});
        const state = game.state;
        applyCommand(state, { type: 'NIGHT' });
        finishNight(state, outcome === 'WIN' ? state.gate : 0);
        if (outcome === 'WIN') state.summary += '\n本场捡到 3 件杂物，可到背包的「杂物」页出售。';
        assert.equal(state.phase, outcome === 'WIN' ? 'DAWN' : 'DAY');
        const lines = [];
        const label = view.ui.label.bind(view.ui);
        view.ui.label = (parent, text, ...args) => {
            lines.push(text);
            return label(parent, text, ...args);
        };
        hud.draw(state, layout, { pads: PADS }, anchors);
        assert.equal(lines.includes(state.summary), false);
        assert(hud.node.getChildByName('button:村民'));
    }
});
test('action badges follow the pressed button face, sit on its upper-right corner and update after resources change',()=>{
    const {game}=session(),view=panelView(game),hud=new GameHud(game,view.art,view.ui,view,()=>{});
    learnPatrol(game.state);
    view.art.contentBounds=()=>({rect:{w:64,h:64},sourceSize:{w:64,h:64},trimOffset:{x:0,y:0}});view.art.get=()=>({});
    const layout={mapTop:280,footerTop:980,gateY:680,height:1280,safeTop:0,dateY:42,resourcesY:124};
    const anchors={towerAnchor:i=>PADS[i],gateAnchor:()=>({x:360,y:680})};
    game.state.gate=1; game.state.population.pending=6;
    hud.draw(game.state,layout,{pads:PADS},anchors);
    for(const [name,panel] of [['村民','people']]) {
        const button=hud.node.getChildByName('button:'+name),face=button.getChildByName('buttonFace'),badge=face.getChildByName('ActionHint:'+panel);
        assert(badge);assert.equal(badge.mouseEnabled,false);assert.equal(badge.width,24);
        assert.equal(badge.y,1);assert.equal(badge.x+badge.width,button.width-1);
        button.event('down',{touchId:1});assert(face.scaleX>1&&face.scaleY<1);assert.equal(badge.parent,face);button.event('up',{touchId:1});assert.equal(face.scaleY,1);
    }
    assert.equal(hud.node.getChildByName('button:建设'), undefined);
    assert(hud.node.getChildByName('GateHotspot').getChildByName('GateHammer').getChildByName('GateActionHint'));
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
    const controls = ['button:村民','button:淡紫儿','TacticsButton','button:英雄'].map(n => hud.node.getChildByName(n));
    assert.deepEqual(controls.map(node => node.x), [12,142,460,590]);
    assert.deepEqual(controls.map(node => node.width), [118,118,118,118]);
    assert.equal(hud.featureTarget('TacticsButton', true), controls[2]);
    game.state.coins=0;hud.clear();hud.draw(game.state,layout,{pads:PADS},anchors);
    assert(!patrol().getChildByName('buttonFace').getChildByName('PatrolActionDot'));
    assert.equal(hud.node.getChildByName('GateHotspot').getChildByName('GateHammer').getChildByName('GateActionHint'),undefined);
});

test('help topics preserve their directory, selected chapter and scroll position without writes', () => {
    const { game, values } = session(), view = panelView(game), saved = canonical([...values]), state = canonical(game.state);
    view.ui.image = imageNode;
    const nodes = node => [node, ...node.children.flatMap(nodes)];
    view.open({ type: 'settings' }); nodes(view.box).find(n => n.name === 'button:玩法说明').event('click');
    assert.equal(view.clickSounds, 1);
    assert.deepEqual(GUIDE_CHAPTERS.map(c => c.title), ['起步', '村民', '建设', '守村']);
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
    assert.equal(toggle.getChildByName('buttonFace').getChildByName('buttonIcon').assetId, 'hud_side_menu');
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

test('daily tasks and the four unlocked activities remain on the right when the left menu is closed', () => {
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
    const { CLINIC } = require(path.join(compiled, 'config/ClinicConfig.js'));
    game.state.legacy.bestNight = CLINIC.unlockWaves;
    game.state.completed = CLINIC.unlockWaves - 1;
    redraw();
    assert.equal(hud.featureTarget('ClinicButton', true), undefined);
    game.state.completed = CLINIC.unlockWaves;
    redraw();
    const clinic = hud.featureTarget('ClinicButton', true);
    assert.equal(clinic.parent, right());
    assert(clinic.y > express.y + express.height);
    clinic.event('click', { touchId: 5 });
    assert.deepEqual(opened, [{ type: 'dailyTasks' }, { type: 'laohu521' }, { type: 'chickenStreak' }, { type: 'xuyongExpress' }, { type: 'clinic' }]);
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
    for (const [button, key] of [[layer().getChildByName('button:设置'), 'settings'],
        [layer().getChildByName('SideMenuToggle'), 'collapse'],
        ...SIDE_FEATURES.map(entry => [hud.featureTarget(entry.name), entry.panel])]) {
        const face = button.getChildByName('buttonFace'), icon = face.getChildByName('buttonIcon');
        assert.equal(icon.assetId, 'hud_side_' + key);
        assert.equal(face.getChildByName('buttonText').visible, false);
        assert.equal(icon.width, HUD.sideButton.artSize);
        assert.equal(icon.x * 2 + icon.width, button.width);
        assert.equal(icon.y * 2 + icon.height, button.height);
    }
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
    const { game } = session(); prepareTestOpening(game.state); game.command({ type: 'NIGHT' }); game.bell(); const view = panelView(game), tick = game.battle.tick;
    for (const reason of ['USER', 'BACKGROUND', 'WAIT_RESUME', 'SAVE_PENDING', 'DISABLED']) game.pause(reason);
    view.open({ type: 'guide', tab: 3 }); game.update(.25); assert.equal(game.battle.tick, tick);
    view.close(); assert.deepEqual([...game.pauses].sort(), ['USER', 'BACKGROUND', 'WAIT_RESUME', 'SAVE_PENDING', 'DISABLED'].sort());
    for (const reason of [...game.pauses]) game.resume(reason);
    game.update(RULE.step); assert.equal(game.battle.tick, tick + Math.floor(NIGHT_PACE.normal));
});

test('tower building is disabled before payment when short of coins or during night', () => {
    const { game } = session(), view = panelView(game); view.ui.image = () => ({});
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
    panels.open({ type: 'guide', tab: 3 });
    const box = overlay.getChildAt(0), rows = box.getChildByName('ScrollList'); rows.setOffset(rows.maximum);
    const panel = panels.current, offset = rows.offset, saved = canonical([...values]), state = canonical(game.state);
    const window = { windowWidth: 390, windowHeight: 844, statusBarHeight: 47, safeArea: { top: 47, bottom: 810 } };
    const menu = { width: 88, height: 32, top: 51, bottom: 83, left: 292, right: 380 };
    const view = Object.create(GameView.prototype);
    view.albumFrame = { node: new Sprite(), sync() {} };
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

function preparationView(game) {
    const view = panelView(game);
    view.ui.image = imageNode;
    const { SpriteFrames } = require(path.join(compiled, 'view/SpriteFrames.js'));
    const clips = require('../../../res/animations.json').animations;
    Object.assign(view.art, {
        portraitId: () => 'portrait',
        animation: id => clips.find(clip => clip.id === id),
        frameId: SpriteFrames.prototype.frameId,
        widthForVisibleHeight: SpriteFrames.prototype.widthForVisibleHeight,
        applyFrame(actor, id) { actor.frame = id; }
    });
    view.resources = { ready:()=>true, states:{night:{phase:'READY'}}, ensure:()=>{} };
    return view;
}

test('night preparation shows full-width tactics before items unlock and returns from enemy details',()=>{
    const {game} = session(), view = preparationView(game);
    learnPatrol(game.state);
    const nodes = node => [node,...node.children.flatMap(nodes)];
    const texts = () => nodes(view.box).map(node => node.text).filter(Boolean);
    const panel = {type:'start'}; view.open(panel);
    assert(texts().includes('敌情') && texts().includes('×' + game.state.wave.entries.length));
    assert(!texts().includes('淡紫儿') && !texts().includes('飞速旋转'));
    assert(!nodes(view.box).some(n => n.name === 'PatrolDetails' || n.name === 'PatrolActionDot'));
    const tactics = nodes(view.box).find(n => n.text === '战技').parent.parent;
    assert.equal(tactics.width, tactics.parent.width);
    assert(texts().some(t => t.startsWith('城门 ' + game.state.gate + '/')));
    assert.equal(nodes(view.box).filter(node => node.name === 'LineupVacancy').length, 3);
    assert(!texts().includes('基础结算合计'));
    assert(!nodes(view.box).some(node => node.name === 'ScrollList'));
    assert.equal(view.box.getChildByName('PreparationContent').scaleX, 1);
    view.layout.safeBottom = view.layout.safeTop + 650;
    view.refresh();
    const content = view.box.getChildByName('PreparationContent');
    const start = view.box.getChildByName('button:开始守村');
    assert(!nodes(view.box).some(node => node.name === 'ScrollList'));
    assert(content.scaleX === content.scaleY && content.scaleX > 0 && content.scaleX < 1);
    assert(content.y + content.height * content.scaleY < start.y);
    assert(content.x + content.width * content.scaleX <= view.box.width);
    assert(view.box.height <= 650);
    assert(start.y + start.height + 48 === view.box.height);
    game.state.wave.entries.push({ ...game.state.wave.entries.at(-1), kind: 'enemy_runner' });
    game.state.wave.entries.push({ ...game.state.wave.entries.at(-1), kind: 'enemy_armored' });
    game.state.wave.entries.push({ ...game.state.wave.entries.at(-1), kind: 'enemy_boar' });
    nodes(view.box).find(node => node.name === 'button:敌情与收支').event('click',{});
    assert.equal(view.current.type,'nightDetails');
    assert.equal(panel.preparationPreview, undefined);
    assert(texts().some(t => t.includes('炮塔 2 座')));
    assert.equal(view.current.back,panel);
    assert(texts().includes('基础结算合计'));
    assert(texts().includes('守村基础奖励') && texts().includes('村民净得（待领）'));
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
    assert(!texts().some(t => t.includes('炮塔 2 座')));
    assert(!texts().includes('淡紫儿') && !texts().includes('飞速旋转'));
    assert(!texts().includes('守村奖励合计'));
    assert.equal(game.state.phase,'DAY');
    nodes(view.box).find(node => node.name === 'button:选英雄').event('click', {});
    assert.equal(view.current.type, 'heroCommittee');
    assert.equal(view.current.back, panel);
    assert(nodes(view.box).some(node => node.name === 'HeroRosterShopLink'));
    view.box.getChildByName('heroCommittee:back').event('click', {});
    assert.equal(view.current, panel);
});

test('备战列阵首帧即用全身立绘，后台和重绘脚点稳定，不改村庄进度', () => {
    const {game} = session(), view = preparationView(game);
    const nodes = node => [node,...node.children.flatMap(nodes)];
    const find = name => nodes(view.box).find(node => node.name === name);
    prepareTestOpening(game.state);
    game.state.selectedHeroes = ['Hero:longlong', 'Hero:zhaoliang', 'Hero:sibeier'];
    const before = canonical(game.state), panel = {type:'start'};
    view.open(panel);
    const team = () => game.state.selectedHeroes.map(id => find('Lineup:' + id));
    const portraits = () => team().map(actor => [actor.assetId, actor.y + actor.height]);
    const expected = [['portrait_hero_longlong_full', 251], ['portrait_hero_zhaoliang_full', 263],
        ['portrait_hero_sibeier_full', 251]];
    assert.deepEqual(portraits(), expected);
    view.advance(.6);
    assert.deepEqual(portraits(), expected);
    game.pause('BACKGROUND');
    view.advance(2);
    assert.equal(panel.preparationTime, .6);
    game.resume('BACKGROUND');
    view.advance(2);
    assert.deepEqual(portraits(), expected);
    view.refresh();
    assert.deepEqual(portraits(), expected);
    assert.equal(canonical(game.state), before);
    find('LineupSelect').event('click', {});
    assert.equal(view.current.type, 'heroCommittee');
    assert.equal(panel.preparationPreview, undefined);
});

test('守夜分包未到时只画村庄，保留重试和敌情，加载后才挂载敌人', t => {
    const {game} = session(), view = preparationView(game);
    const previous = { timer: Laya.timer, Text: Laya.Text };
    t.after(() => Object.assign(Laya, previous));
    Laya.timer = { frameLoop() {}, clearAll() {} };
    Laya.Text = class extends Sprite { static SHRINK = 'shrink'; };
    const nodes = node => [node,...node.children.flatMap(nodes)];
    const find = name => nodes(view.box).find(node => node.name === name);
    const state = {phase:'DECODE',progress:1}, requests = [];
    view.resources = { ready:id=>id === 'village' || state.phase === 'READY', states:{night:state}, ensure:id=>requests.push(id) };
    const animation = view.art.animation;
    view.art.animation = id => { assert(!id.startsWith('enemy_') || state.phase === 'READY'); return animation(id); };
    view.open({type:'start'});
    assert(find('PreparationLineup') && find('button:敌情与收支').mouseEnabled);
    assert(find('ResourceProgress') && !find('button:开始守村').mouseEnabled);
    state.phase = 'FAILED'; view.refresh();
    find('button:重试准备守村').event('click', {});
    assert.deepEqual(requests, ['night','night']);
    state.phase = 'READY'; view.refresh();
    assert(find('button:开始守村').mouseEnabled && !find('ResourceProgress'));
    assert(nodes(view.box).some(node => node.name.startsWith('WaveEnemy:') && node.frame));
});

test('彩蛋按展示数量缩放并整组居中，全部到位后依次破壳', t => {
    const previous = Laya.timer, Base = Laya.Sprite;
    t.after(() => { Laya.timer = previous; Laya.Sprite = Base; });
    Laya.timer = { frameLoop() {}, clearAll() {} };
    Laya.Sprite = class extends Base {
        constructor() {
            super();
            this.graphics.drawEllipse = (x, y, rx, ry) => { if (!x && !y) this.radius = ry; };
            this.graphics.drawRoundRect = (x, y, w, h) => { this.card ??= { w, h }; };
        }
    };
    const patterns = [[1], [2], [3], [2, 2], [3, 2], [3, 3], [4, 3], [4, 4], [3, 3, 3], [5, 5]];
    const near = (a, b) => assert(Math.abs(a - b) < 1e-6, a + ' vs ' + b);
    for (const available of [1190, 650]) {
        let lastRadius = Infinity, lastCard = Infinity;
        for (const pattern of patterns) {
            const n = pattern.reduce((a, b) => a + b);
            const { game } = session(), view = panelView(game);
            view.ui.image = imageNode;
            view.layout.safeBottom = view.layout.safeTop + available;
            // 首抽每种奖励只展示一次。普通连抽展开重复卡，额外数量仅用于验证排布。
            if (n === 3) game.command({ type: 'DRAW_CARDS', size: 1, starter: true, previousSerial: 0 });
            else game.state.lastCardDraw = { serial: 1, starter: false, size: n === 1 ? 1 : n <= 5 ? 5 : 10,
                entries: [{ id: 'Hero:zhizhuo', count: n }] };
            view.open({ type: 'heroDraw', heroDrawMotion: { after: 0 } });
            const stage = view.box.getChildByName('HeroEggStage');
            const eggs = n === 1 ? [stage.egg] : stage.eggs.map(e => e.node);
            const cards = n === 1 ? [stage.portrait] : stage.eggs.map(e => e.card);
            const delay = Math.floor((n - 1) / 5) * 310 + (n - 1) % 5 * 47;
            const crack = n === 1 ? 1860 : 1160 + delay + 450 + 240;
            assert.equal(stage.end, n > 5 ? 3520 : 2800);
            for (const ms of [crack - 240, crack - 1]) {
                stage.frame(ms);
                assert(eggs.every(egg => egg.visible) && cards.every(card => !card.visible));
                near(eggs[0].y + eggs.at(-1).y, stage.height);
                let offset = 0;
                for (const length of pattern) {
                    const row = eggs.slice(offset, offset + length);
                    near(row[0].x + row.at(-1).x, stage.width);
                    for (const egg of row) near(egg.y, row[0].y);
                    offset += length;
                }
            }
            assert(eggs[0].radius < lastRadius);
            lastRadius = eggs[0].radius;
            stage.frame(crack);
            assert(!eggs[0].visible && eggs.slice(1).every(egg => egg.visible));
            stage.frame(stage.end - 1);
            assert(cards.every(card => card.visible));
            const width = cards[0].card.w * cards[0].scaleX;
            assert(width < lastCard);
            lastCard = width;
            for (const [i, card] of cards.entries()) {
                near(card.x, eggs[i].x);
                if (n > 1) near(card.y, eggs[i].y);
                const half = card.card.h * card.scaleY / 2;
                assert(card.x > width / 2 && card.x < stage.width - width / 2);
                assert(card.y > half && card.y < stage.height - half);
                for (const next of cards.slice(i + 1))
                    assert(Math.abs(next.x - card.x) >= width || Math.abs(next.y - card.y) >= half * 2);
            }
        }
    }
});


test('五连与十连按首颗破壳播放一次音效，重绘不重播，跳过不影响到账', t => {
    let time = 0, render;
    const previous = Laya.timer;
    t.after(() => { Laya.timer = previous; });
    Laya.timer = { frameLoop(frames, target, update) { render = update; }, clearAll() {} };
    t.mock.method(Date, 'now', () => time);
    for (const [size, crack, end] of [[5, 2038, 2800], [10, 2348, 3520]]) {
        const { game } = session(), view = panelView(game), cues = [];
        view.ui.image = imageNode;
        view.heroDrawSound = cue => cues.push(cue);
        prepareTestOpening(game.state);
        game.state.coins = 1000;
        game.command({ type: 'DRAW_CARDS', size, starter: false, previousSerial: 0 });
        const receipt = canonical(game.state.lastCardDraw);
        const panel = { type: 'heroDraw', heroDrawMotion: { after: 0 } };
        const start = time;
        view.open(panel);
        const step = ms => { time = start + ms; render(); };
        step(350); step(1160); step(crack - 1);
        assert.deepEqual(cues, ['flush', 'pop']);
        view.refresh();
        step(crack); view.refresh(); step(crack + 1);
        assert.deepEqual(cues, ['flush', 'pop', 'reveal']);
        if (size === 5) {
            step(end - 1);
            assert(view.box.getChildByName('HeroEggStage'));
            step(end);
        } else {
            view.box.getChildByName('HeroDrawSkip').event('click', {});
            assert.equal(cues.at(-1), null);
        }
        assert.equal(panel.heroDrawMotion, undefined);
        assert(view.box.getChildByName('HeroDrawReceipt'));
        assert.equal(canonical(game.state.lastCardDraw), receipt);
    }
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
    assert.equal(view.current.tab, 3);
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
    assert(text().includes('待合成') && text().includes('同名卡已集齐'));
    assert(!text().some(label => /智卓|双瓶|传闻/.test(label)));
    assert(!collect().some(n => n.name === 'HeroPortraitMask' || n.name.startsWith('HeroDetailSection:')));
    collect().find(n => n.name === 'HeroCombineAction').event('click');
    assert.equal(view.current.type, 'spendConfirm');
    assert.equal(view.current.spend.title, '合成英雄');
    assert.equal(view.current.spend.material.image,'zhizhuo_portrait');
    assert(view.current.spend.material.avatarOnly);
    assert(text().includes('同名英雄卡') && text().includes('×' + view.current.spend.material.count));
    assert(!text().some(label => /智卓|双瓶|传闻/.test(label)));
    assert(view.box.getChildByName('ConfirmExpense').getChildByName('HeroCardHead'));
    assert(!view.box.getChildByName('ConfirmExpense').getChildByName('ConfirmCoin'));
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

test('商城和卡册保持同一尺寸，极短屏按安全区缩放，货架独立滚动', () => {
    const { game } = session(), view = panelView(game);
    prepareTestOpening(game.state);
    view.ui.image = imageNode;
    for (const [safeHeight, expected] of [[1190, 1124], [1100, 1052], [900, 972], [580, 972]]) {
        view.layout.safeBottom = view.layout.safeTop + safeHeight;
        view.open({type:'shop'});
        const width = view.box.width;
        assert.equal(view.box.height, expected);
        for (const name of ['button:战斗道具', 'button:弹药', 'OpenCardShop', 'CardCatalogTab:patrol',
            'CardCatalogTab:tactics', 'CardCatalogTab:heroes', 'button:消耗品']) {
            view.box.getChildByName(name).event('click');
            assert.equal(view.box.width, width, name);
            assert.equal(view.box.height, expected, name);
            assert(view.box.height * (view.box.scaleY ?? 1) <= safeHeight - 48);
            assert(view.box.getChildByName("ShopStall"));
        }
        view.close();
    }
});

test('shop catalog tabs filter cards and restore the same page and scroll after leaving it', () => {
    const { game } = session(), view = panelView(game);
    const { HERO_CARD_ROSTER } = require(path.join(compiled, 'config/HeroCardConfig'));
    const { TACTICS } = require(path.join(compiled, 'config/TacticConfig'));
    const { prepareTestOpening } = require(path.join(compiled, 'game/TestTools'));
    view.ui.image = imageNode;
    const panel = { type: 'shop', tab: 3 };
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
    assert(nodes(view.box.getChildByName('ShopStall')).some(node => node.text === '马桶彩蛋机'));
    assert(offer().getChildByName('CardDrawBuy:1'));
    assert(offer().getChildByName('CardDrawBuy:5'));
    assert(offer().getChildByName('CardDrawBuy:10'));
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

test('英雄名册三列固定外框，滚动到指定英雄，换页和选择不改阵容', () => {
    const { game } = session(), view = panelView(game);
    const { HERO_CARD_ROSTER } = require(path.join(compiled, 'config/HeroCardConfig.js'));
    const { heroCardCost } = require(path.join(compiled, 'game/HeroCollection.js'));
    const s = game.state, ids = HERO_CARD_ROSTER.map(h => h.actorId);
    s.openingGuide.complete = true;
    view.ui.image = imageNode;
    ids.forEach(id => grantTestHero(s, id));
    s.selectedHeroes = ids.slice(0, 3);
    s.heroCards.living[ids.at(-1)].stars = 16;
    const before = canonical(s);
    const page = {type:'heroCommittee', heroFocus:"Hero:caodazhuang"};
    const all = node => [node, ...node.children.flatMap(all)];
    const get = name => all(view.box).find(n => n.name === name);
    const frame = () => {
        assert.deepEqual([view.box.name,view.box.width,view.box.height],['panel:英雄名册',668,1124]);
        assert.equal(get('HeroStarAction').y, 1029);
        assert.equal(get('HeroLineupAction').y, 1029);
    };
    view.open(page);
    frame();
    assert.equal(page.heroSelection, "Hero:caodazhuang");
    assert(!page.heroFocus && page.scroll > 0);
    assert(!get('HeroLineupAction').mouseEnabled);
    const list = get('ScrollList');
    assert.equal(list.content.children.length, ids.length);
    const [a,b,c,d] = list.content.children;
    assert.equal(a.y,c.y);
    assert(b.x > a.x+a.width && c.x > b.x+b.width && d.y > a.y+a.height);
    const focused = get("heroCommittee:" + page.heroSelection);
    assert(list.rowVisible(focused.y, focused.height));
    for (const id of ids) {
        const tile = get('heroCommittee:' + id);
        if (id !== page.heroSelection) tile.event('click',{});
        assert.equal(page.heroSelection,id);
        const scroll = page.scroll;
        const cost = heroCardCost(id,s.heroCards.living[id].stars);
        assert(get('heroCommittee:' + id).getChildByName('HeroCardProgress').children.some(n => n.text === '0 / ' + cost));
        get('button:资料').event('click');
        frame();
        assert(get('HeroPortrait:' + id) && get('HeroDetailSection:0'));
        if (id === 'Hero:caodazhuang') assert(get('readout:icon_coin'));
        get('button:传闻').event('click');
        frame();
        assert(get('HeroDetailSection:1'));
        get('heroCommittee:back').event('click');
        frame();
        assert.equal(page.scroll, scroll);
        assert.equal(page.heroSelection,id);
    }
    assert.equal(canonical(s),before);
});

test('首抽名册固定操作栏从合成接到上阵与完成，升星只提交一次', () => {
    const {game} = session(), view = panelView(game);
    view.ui.image = imageNode;
    game.changed = () => view.refresh();
    game.command({type:'DRAW_CARDS',size:1,starter:true,previousSerial:0});
    const page = {type:'heroCommittee'};
    view.open(page);
    const tap = name => view.box.getChildByName(name).event('click',{});
    tap('HeroCombineAction');
    tap('button:确认合成');
    const hero = 'Hero:zhizhuo';
    assert.equal(game.state.heroCards.living[hero].stars,1);
    tap('HeroLineupAction');
    assert.deepEqual(game.state.selectedHeroes,[hero]);
    tap('HeroRosterDone');
    assert(!view.current);
    game.state.openingGuide.complete = true;
    game.state.heroCards.cards[hero] = 2;
    view.open(page);
    const tile = view.box.getChildByName('ScrollList').content.getChildByName('heroCommittee:' + hero);
    assertCellBadge(tile,'HeroCardActionHint');
    tap('button:资料');
    tap('HeroStarAction');
    const confirm = view.box.getChildByName('button:确认升星');
    confirm.event('click'); confirm.event('click');
    assert.equal(game.state.heroCards.living[hero].stars,2);
    assert.equal(game.state.heroCards.cards[hero],0);
    assert.equal(view.current.heroPreview, hero);
    tap('HeroLineupAction');
    assert.deepEqual(game.state.selectedHeroes,[]);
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
    const descendants = node => [node, ...node.children.flatMap(descendants)];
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
        const button = page.heroPreview ? descendants(view.box).find(n => n.name === 'HeroPortrait:' + hero) : card();
        const picture = descendants(button).find(n => n.frame === frame);
        assert(picture);
        assert(!picture.filters?.length);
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

test('确认框分列显示收益和完整费用，金额不足时差额独立，取消不提交', () => {
    const { game } = session(), view = panelView(game);
    view.ui.image = imageNode;
    const wallet = game.state.coins;
    for (const coins of [9876, 12345, 123456]) {
        view.confirmSpend({ title: '升级城门', actionText: '确认升级', benefit: '耐久上限', detail: '200 → 300', coins },
            () => assert.fail('余额不足不能提交'));
        const left = view.box.getChildByName('ConfirmBenefit'), right = view.box.getChildByName('ConfirmExpense');
        const confirm = view.box.getChildByName('button:确认升级'), coin = right.getChildByName('ConfirmCoin');
        const price = right.children.find(n => n.text === String(coins));
        const shortage = right.children.find(n => n.text === '还差 ' + (coins - wallet));
        assert(left.children.some(n => n.text === '200 → 300'));
        assert(left.x + left.width < right.x && right.y + right.height < confirm.y);
        assert.equal(price.fontSize, 46);
        assert(price.y < shortage.y && price.x + price.width <= right.width);
        if (coins >= 10000) {
            assert.equal(price.x + price.width / 2, right.width / 2);
            assert(coin.y + coin.height < price.y);
        } else assert(coin.x + coin.width < price.x);
        assert(!confirm.handlers.click);
        view.box.getChildByName('button:取消').event('click');
        assert.equal(game.state.coins, wallet);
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
    game.state.gate=80; game.state.coins=20; view.open({type:'gate'});
    const gate = view.current, menu = () => view.overlay.children.at(-1);
    const row = menu();
    assert.equal(row.name, 'GateActions');
    row.getChildByName('button:修满').event('click',{});
    assert.equal(view.current, gate);
    assert.deepEqual([game.state.gate,game.state.coins],[80,20]);
    row.getChildByName('button:修一次').event('click',{});
    assert.equal(view.current.type,'spendConfirm');
    assert.deepEqual([game.state.gate,game.state.coins],[80,20]);
    const confirm = view.box.getChildByName('button:确认修复');
    confirm.event('click',{}); confirm.event('click',{});
    assert.equal(view.current, gate);
    assert.deepEqual([game.state.gate,game.state.coins],[120,13]);
    game.state.coins=14; view.refresh();
    menu().getChildByName('button:修满').event('click',{});
    assert.equal(view.current.type,'spendConfirm');
    assert.deepEqual([game.state.gate,game.state.coins],[120,14]);
    view.box.getChildByName('button:确认修满').event('click',{});
    assert.equal(view.current,gate);
    assert.deepEqual([game.state.gate,game.state.coins],[200,0]);
    assert(!menu().getChildByName('button:修满'));
    assert(!menu().getChildByName('button:修复'));
});
test('gate upgrade keeps existing damage and is available on the map even at full durability', () => {
    const {game} = session(), view = panelView(game); view.ui.image=imageNode;
    const {gateCapacity,upgradeCost}=require(path.join(compiled, 'game/Growth'));
    game.state.coins = upgradeCost('GATE',game.state.gateLevel).coins;
    view.open({type:'gate'});
    const menu = () => view.overlay.children.at(-1);
    assert(menu().getChildByName('button:加固').handlers.click);
    game.state.gate -= 1; view.refresh();
    assert(menu().getChildByName('button:修复'));
    assert(!menu().getChildByName('button:修满'));
    const level=game.state.gateLevel;
    menu().getChildByName('button:加固').event('click',{});
    view.box.getChildByName('button:确认升级').event('click',{});
    assert.equal(game.state.gateLevel,level+1);
    assert.equal(game.state.coins,0);
    assert.equal(game.state.gate,gateCapacity(game.state)-1);
});

test('a short screen displays the full victory breakdown and collect button without scrolling', () => {
    const { game } = session(), view = panelView(game); view.ui.image = imageNode;
    const { drawNightResult } = require(path.join(compiled, 'view/panels/NightResultPanel'));
    const safeHeight = 680;
    let claimed = false;
    const { box, sources, animate } = drawNightResult(view, { night: 12, base: 79, labor: 25, boss: 15, total: 141,
        gatePercent: 82, stars: 3, multiplier: 1.5, bonus: 47, ordinaryTotal: 94,
        patrol: { deployments: 5, kills: 15 } }, false, () => claimed = true, safeHeight);
    assert(box.height < safeHeight);
    assert.equal(box.getChildByName('ScrollList'), undefined);
    const body = box.getChildByName('NightVictoryBody'), claim = box.getChildByName('button:回村');
    assert(body.y + body.height * body.scaleY < claim.y);
    assert.equal(body.getChildByName('NightVictoryStars').getChildByName('NightVictoryStar2').width, 114);
    assert(box.height > claim.y + claim.height);
    const texts = node => [node.text, ...node.children.flatMap(texts)].filter(Boolean);
    assert(texts(box).includes('第 12 波 · 村民待领'));
    assert(texts(box).includes('+25'));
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

test('population and villagers open the same panel without collecting; the footer has no shortcut', () => {
    const { game } = session(), view = panelView(game);
    let dest;
    view.open = p => dest = p;
    const hud = new GameHud(game, view.art, view.ui, view, () => {});
    const layout = { mapTop:280, footerTop:980, gateY:680, height:1280, safeTop:0, dateY:42, resourcesY:124 };
    const anchors = { towerAnchor:i=>PADS[i], gateAnchor:()=>({x:360,y:680}) };
    const nodes = node => [node, ...node.children.flatMap(nodes)];
    const s = game.state;
    s.population.pending = 42;
    s.houses = 2500;
    s.population.ages[0] = 1800;
    const before = canonical(s);
    hud.draw(s, layout, { pads: PADS }, anchors);
    const controls = nodes(hud.node);
    assert(!controls.some(n => /button:(家庭|一键领取|领取)/.test(n.name)));
    assert(controls.some(n => /^1\.8k\//.test(n.text)));
    for (const name of ['PopulationHotspot', 'button:村民']) {
        dest = null;
        controls.find(n => n.name === name).event('click');
        assert.deepEqual(dest, {type:'people'});
        assert.equal(canonical(s), before);
    }
    s.population.pending = 0;
    hud.clear(); hud.draw(s, layout, { pads: PADS }, anchors);
    assert(!nodes(hud.node).some(n => n.name === 'ActionHint:people'));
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
    assert(button.x > hud.node.getChildByName('TacticsButton').x);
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
test('essence targets list only living heroes and show remaining lifespan before confirmation',()=>{
    const {game}=session(),view=panelView(game),s=game.state;
    view.ui.image=imageNode;view.art.portraitId=()=> 'portrait';s.legacy.bestNight=50;
    game.villageItems.saveItems({liang_essence: 1});
    const actor = 'Hero:zhizhuo';
    grantTestHero(s, actor);
    const before=canonical(s);
    const bag={type:'backpack'};
    view.open(bag);
    const contents=()=>view.box.getChildByName('ScrollList').content;
    contents().getChildByName('BackpackItem:liang_essence').event('click');
    const rows=contents().children.filter(row=>row.name.startsWith('EssenceTarget:'));
    assert.deepEqual(rows.map(r=>r.name),['EssenceTarget:'+actor]);
    assert(rows[0].children.some(c=>c.text===`剩 ${s.heroCards.living[actor].years} 天 · 不限使用次数`));
    assert.equal(view.current,bag);
    rows[0].getChildByName('button:使用').event('click');
    assert.equal(view.current.type,'essenceConfirm');assert.equal(view.current.id,actor);
    assert.equal(canonical(s),before);
});
test('a newly drawn tactic shows one action badge and inspecting it clears unread status', () => {
    const {game}=session(), view=panelView(game), {TACTICS}=require(path.join(compiled,'config/TacticConfig'));
    prepareTestOpening(game.state);
    view.ui.image=imageNode;
    const focus=TACTICS.at(-2), other=TACTICS.at(-1);
    game.state.tactics.learned.push(focus.id, other.id);
    const unread=new Set([focus.id,other.id]);
    view.tacticsNotices={get unread(){return unread.size>0},hasUnread:id=>unread.has(id),markSeen:id=>unread.delete(id)};
    const panel={type:'tactics'};
    view.open(panel);
    const list=()=>view.box.getChildByName('ScrollList');
    const row=id=>list().content.getChildByName('TacticCard:'+id);
    assertCellBadge(row(focus.id),'TacticReadHint');
    assertCellBadge(row(other.id),'TacticReadHint');
    list().setOffset(list().maximum);
    const saved=list().offset;
    row(focus.id).event('click');
    assert.equal(panel.tacticSelection,focus.id);
    assert.equal(panel.preview,undefined);
    assert.deepEqual([...unread],[focus.id,other.id]);
    view.box.getChildByName('button:资料').event('click');
    assert.equal(view.current,panel);assert.equal(panel.preview,focus.id);
    assert.deepEqual([...unread],[other.id]);
    view.box.getChildByName('button:返回卡册').event('click');
    assert.equal(view.current,panel);assert.equal(panel.preview,undefined);assert.equal(panel.scroll,saved);
    assert(!row(focus.id).getChildByName('TacticReadHint'));
    assertCellBadge(row(other.id),'TacticReadHint');
});
test('the grid hides undrawn tactics, keeps a single shop link and separates selection from equipment',()=>{
    const {game}=session(),view=panelView(game),{TACTICS}=require(path.join(compiled,'config/TacticConfig'));
    view.ui.image=imageNode;
    const labels=n=>[n.text||'',...n.children.flatMap(labels)].join(' ');
    const list=()=>view.box.getChildByName('ScrollList');
    const card=id=>list().content.getChildByName('TacticCard:'+id);
    const expanded=()=>view.box.getChildByName('TacticDetails');
    const { nightPace, usesPercentCombat } = require(path.join(compiled,'config/RuleConfig'));
    for(let revealed=0; revealed <= TACTICS.length; revealed++){
        game.state.tactics.learned=TACTICS.slice(0,revealed).map(t=>t.id);
        view.open({type:'tactics'});const content=list().content;
        assert.equal(content.children.filter(c=>c.name.startsWith('TacticCard:')).length,revealed);
        const unknown=content.children.filter(c=>c.name==='UnknownTactic');
        assert.equal(unknown.length,TACTICS.length-revealed);
        assert(unknown.every(c=>!c.handlers.click));
        assert.equal(view.box.children.filter(c=>c.name==='TacticShopLink').length,1);
        assert.equal(content.children.filter(c=>list().rowVisible(c.y,c.height)).length,6);
        for(const t of TACTICS.slice(revealed))assert(!labels(view.box).includes(t.name));
        for(const t of TACTICS)assert(!labels(view.box).includes(t.lore));
    }
    prepareTestOpening(game.state);
    const panel={type:'tactics'};
    view.open(panel);
    assert(!view.box.getChildByName('TacticEquip:'+DEFAULT_TACTIC));
    const drawn=JSON.stringify(game.state.tactics);
    for(const {id} of TACTICS){
        const t=tacticDefinition(id,game.state.wave.rhythm,nightPace(game.state.night),usesPercentCombat(game.state.night));
        card(id).event('click');
        assert.equal(panel.tacticSelection,id);
        assert(list().rowVisible(card(id).y,card(id).height));
        assert.equal(panel.preview,undefined);
        view.box.getChildByName('button:资料').event('click');
        assert.equal(view.current,panel);assert.equal(panel.preview,id);
        assert.equal(expanded().getChildByName('TacticEffect').text,t.summary);
        assert.equal(expanded().getChildByName('TacticLore'),undefined);
        expanded().getChildByName('button:使用').event('click');
        const timing=expanded().getChildByName('TacticTiming').text;
        assert(timing.includes(t.usesPerNight === undefined ? '冷却型 · '+t.cooldownSeconds+' 秒' : '每场 '+t.usesPerNight+' 次'));
        expanded().getChildByName('button:传闻').event('click');
        const lore=expanded().getChildByName('TacticLore');
        assert.equal(lore.text,t.lore);assert(lore.height>=lore.textHeight);
        assert.equal(expanded().getChildByName('TacticEffect'),undefined);
        view.box.getChildByName('PanelBack').event('click');
        assert.equal(panel.preview,undefined);assert.equal(panel.tacticSelection,id);
    }
    assert.equal(JSON.stringify(game.state.tactics),drawn);
    const commands=[];view.send=command=>commands.push(command);
    game.state.coins=0;
    const id=TACTICS[1].id;
    card(id).event('click');
    view.box.getChildByName('TacticEquip:'+id).event('click');
    assert.deepEqual(commands,[{type:'TACTIC_EQUIP',id,slot:0}]);
    game.state.tactics.learned=[];
    game.state.tactics.equipped=null;
    game.state.completed=0;
    view.open({type:'guide',tab:3});for(const t of TACTICS.slice(1))assert(!labels(view.box).includes(t.name));
});

test('first tactic is ready in the fixed footer and only a saved equip ends onboarding', () => {
    const { game } = session(), view = panelView(game);
    const hero = require(path.join(compiled, 'config/HeroCardConfig')).HERO_CARD_ROSTER[0].actorId;
    game.command({ type: 'DRAW_CARDS', size: 1, starter: true, previousSerial: 0 });
    game.command({ type: 'SPEND_HERO_CARDS', id: hero, stars: 0, generation: 0 });
    game.command({ type: 'SET_HERO_TEAM', ids: [hero] });
    view.ui.image = imageNode;
    game.changed = () => view.refresh();
    const panel = { type: 'tactics' };
    view.open(panel);
    const button = view.box.getChildByName('TacticEquip:' + DEFAULT_TACTIC);
    assert(button.handlers.click && button.y + button.height <= view.box.height);
    assert(!game.state.openingGuide.complete);
    const write = game.saves.port.write;
    game.saves.port.write = () => { throw Error('首次装配写盘失败'); };
    button.event('click');
    assert(game.saves.pending && panel.pendingTactic.openingEquip);
    assert(!game.state.openingGuide.complete && game.state.tactics.equipped === null);
    assert.equal(view.current, panel);
    game.saves.port.write = write;
    game.retry();
    assert.equal(view.current, null);
    assert.equal(game.state.tactics.equipped, DEFAULT_TACTIC);
    assert(game.state.openingGuide.complete && !panel.pendingTactic);
});

test('slot change locates a spare offscreen without equipping, and night mode keeps only details', () => {
    const { game } = session(), view = panelView(game);
    const last = require(path.join(compiled, 'config/TacticConfig')).TACTICS.at(-1);
    const s = game.state;
    prepareTestOpening(s);
    s.tactics.extraSlots = [null];
    s.tactics.learned.push(last.id);
    view.ui.image = imageNode;
    const panel = { type: 'tactics', tacticSelection: DEFAULT_TACTIC };
    view.open(panel);
    view.box.getChildByName('TacticSlot:2').event('click');
    const list = view.box.getChildByName('ScrollList');
    const card = list.content.getChildByName('TacticCard:' + last.id);
    assert(list.rowVisible(card.y, card.height) && panel.scroll > 0);
    assert(view.box.getChildByName('TacticEquip:' + last.id).handlers.click);
    assert.equal(s.tactics.extraSlots[0], null);
    s.phase = 'NIGHT';
    view.refresh();
    assert(!view.box.getChildByName('TacticShopLink') && !view.box.getChildByName('TacticEquip:' + last.id));
    view.box.getChildByName('button:资料').event('click');
    assert(view.box.getChildByName('TacticDetails').getChildByName('TacticEffect'));
    assert(!view.box.getChildByName('TacticEquip:' + last.id));
});

test('round slots retain their page until unlock and show affordability only for a spare tactic', () => {
    const { game, values } = session(), view = panelView(game);
    view.ui.image = imageNode;
    const guide = () => view.box.getChildByName('TacticSlotGuide');
    const choose = i => view.box.getChildByName(`TacticSlot:${i}`).event('click');
    const confirm = () => view.box.getChildByName('button:确认解锁');
    const panel = { type: 'tactics', scroll: 186 };
    game.guides.mark('tacticChange');
    game.guides.mark('tacticAction');
    prepareTestOpening(game.state);
    game.state.tactics.learned.push(require(path.join(compiled,'config/TacticConfig')).SHIELD_TACTIC);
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
    assert(!view.box.getChildByName('TacticSlot:2').getChildByName('TacticSlotUnlockHint'));
    choose(2);
    assert(view.box.getChildByName('ConfirmExpense').children.some(node => node.text === '还差 5'));
    assert(!confirm().handlers.click);
    view.box.getChildByName('button:取消').event('click');
    choose(3);
    assert(view.box.children.some(node => node.text === '请按顺序解锁战技槽'));
    assert(!confirm().handlers.click);
    view.box.getChildByName('button:取消').event('click');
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
    prepareTestOpening(s);
    view.open(overview);
    const slot = n => view.box.getChildByName(`TacticSlot:${n}`);
    const row = id => view.box.getChildByName('ScrollList').content.getChildByName('TacticCard:' + id);
    assert(!tacticActionReady(s));
    assert(!slot(1).getChildByName('TacticSlotActionHint'));
    assert(!row(SHIELD_TACTIC));
    s.tactics.learned.push(SHIELD_TACTIC);
    assert(!tacticActionReady(s));
    s.tactics.extraSlots = [null];
    assert(tacticActionReady(s));
    view.open(overview);
    assert(!slot(1).getChildByName('TacticSlotActionHint'));
    assertCellBadge(slot(2), 'TacticSlotActionHint');
    slot(2).event('click');
    assert.equal(view.current, overview);
    assert.equal(overview.index, 1);
    assert(!slot(2).getChildByName('TacticSlotActionHint'));
    row(DEFAULT_TACTIC).event('click');
    assert(!view.box.getChildByName('TacticEquip:'+DEFAULT_TACTIC));
    row(SHIELD_TACTIC).event('click');
    assert.equal(s.tactics.extraSlots[0],null);
    const equip = view.box.getChildByName('TacticEquip:'+SHIELD_TACTIC), commands = [];
    assert(equip.getChildByName('buttonFace').getChildByName('TacticChoiceActionHint'));
    view.send = command => commands.push(command);
    equip.event('click');
    assert.deepEqual(commands,[{type:'TACTIC_EQUIP',id:SHIELD_TACTIC,slot:1}]);
    assert.notEqual(view.current.type,'spendConfirm');
    delete overview.pendingTactic;
    s.tactics.extraSlots[0] = SHIELD_TACTIC;
    assert(!tacticActionReady(s));
    view.open(overview);
    assert(!slot(2).getChildByName('TacticSlotActionHint'));
    view.box.getChildByName('TacticEquip:'+SHIELD_TACTIC).event('click');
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
        const body=guide.node.getChildByName('ZhizhuoGuideBody');
        assert(body.html && body.text.includes('<font color='));
        assert.equal(body.text.replace(/<[^>]+>/g,''),STARTER_LESSONS[wave-1].text);
        assert(guide.node.y+guide.node.height<layout.footerTop);
        assert.equal(game.pauses.size,0);
        if(wave===1)guide.tick(wave,layout,9);
        else guide.node.getChildByName('button:知道了').event('click');
        guide.tick(wave,layout,0);assert(!guide.node.visible);
    }
    const reopened=attach();reopened.tick(1,layout,0);assert(!reopened.node.visible);
    records.clear();const migrated=attach();migrated.tick(3,layout,0);
    assert.equal(migrated.node.getChildByName('ZhizhuoGuideBody').text.replace(/<[^>]+>/g,''),STARTER_LESSONS[2].text);
    migrated.tick(null,layout,0);assert(!migrated.node.visible);
    migrated.tick(4,layout,0);migrated.node.getChildByName('button:知道了').event('click');
    const acknowledged=attach();acknowledged.tick(4,layout,0);assert(!acknowledged.node.visible);
    assert(STARTER_LESSONS.every(lesson=>GUIDE_CHAPTERS[0].sections[0].body.includes(lesson.text)));
});

test('guide emphasis distinguishes actions, rewards, costs and abilities without changing the copy',()=>{
    const { guideText, VILLAGE_TIPS, EXPRESS_GUIDE }=require(path.join(compiled,'view/config/StarterGuideConfig.js'));
    for(const copy of [...Object.values(VILLAGE_TIPS),...Object.values(EXPRESS_GUIDE).map(x=>x.text)]){
        const html=guideText(copy);
        assert.match(html,/<font color="#[0-9a-f]{6}">/);
        assert.equal(html.replace(/<[^>]*>/g,''),copy);
    }
    const text=guideText('城门受损。打开背包，用修门工具免费修门。');
    const colors=new Map([...text.matchAll(/<font color="([^"]+)">([^<]+)<\/font>/g)].map(([,color,word])=>[word,color]));
    assert.deepEqual([...colors.keys()],['城门受损','打开背包','修门工具','免费修门']);
    assert.equal(new Set(colors.values()).size,4);
    assert.notEqual(guideText('点我倒带','field'),guideText('点我倒带'));
});

test('guide coin line fits between text and action while the panel clock is stopped',()=>{
    const { StarterGuide }=require(path.join(compiled,'view/StarterGuide.js'));
    const { EXPRESS_GUIDE }=require(path.join(compiled,'view/config/StarterGuideConfig.js'));
    const view=panelView(session().game), root=new Sprite().size(720,1024), layout={safeTop:40,safeBottom:990,footerTop:810};
    const guide=new StarterGuide({read:()=>null,write(){assert.fail('no acknowledgement')}},view.art,view.ui,[EXPRESS_GUIDE.claim]);
    root.addChild(guide.node);
    for(let i=0;i<100;i++)guide.follow(EXPRESS_GUIDE.claim.text,layout,undefined,0,.1);
    const body=guide.node.getChildByName('ZhizhuoGuideBody'), coin=guide.node.getChildByName('readout:icon_coin');
    assert(guide.node.visible && guide.node.alpha===1);
    assert(coin.y>body.y+body.height && coin.y+coin.height<guide.node.getChildByName('button:知道了').y);
    assert.equal(coin.getChildByName('readoutText').text,EXPRESS_GUIDE.claim.coins);
});

test('guide shade leaves a live target window and disappears with the guide',()=>{
    const { StarterGuide }=require(path.join(compiled,'view/StarterGuide.js'));
    const view=panelView(session().game),root=new Sprite().size(720,1200),layout={footerTop:960,safeTop:40,safeBottom:1160};
    const label=view.ui.label;
    view.ui.label=(...args)=>Object.assign(label(...args),{textHeight:71});
    const guide=new StarterGuide({read:()=>null,write(){}},view.art,view.ui),rects=[];
    root.addChild(guide.spotlight);root.addChild(guide.node);
    guide.spotlight.graphics.drawRect=(...args)=>rects.push(args);
    const rings=[],rounds=[];
    guide.halo.graphics.drawRoundRect=(...args)=>rings.push(args);
    guide.halo.graphics.drawCircle=(...args)=>rounds.push(args);
    const target=new Sprite().pos(300,1020).size(120,110);
    target.visible=true;target.localToGlobal=point=>point.setTo(target.x+point.x,target.y+point.y);
    guide.tick(1,layout,0,target);
    assert(guide.spotlight.visible && !guide.spotlight.mouseEnabled);
    const title=guide.node.getChildByName('GuideTitle'), body=guide.node.getChildByName('ZhizhuoGuideBody');
    const portrait=guide.node.getChildByName('GuidePortrait'), button=guide.node.getChildByName('button:知道了');
    const badge=guide.node.getChildByName('GuideName'), pointer=guide.node.getChildByName('GuidePointer');
    assert(!title.visible && badge.text==='村长·智卓');
    assert.equal(body.fontSize,32);
    assert.equal(body.align,'center');
    assert(portrait.x+portrait.width<body.x && badge.x+badge.width<body.x);
    assert.equal(button.x+button.width/2,body.x+body.width/2);
    assert.equal(button.height,82);
    assert(body.y+body.height<button.y && button.y+button.height<guide.node.height);
    assert(guide.node.height<300);
    assert.equal(rects.length,4);
    assert.deepEqual(rings.at(-1).slice(0,4),[292,1012,136,126]);
    assert(pointer.visible && pointer.scaleY===1);
    assert.equal(pointer.x+guide.node.x,360);
    const tips=[];
    pointer.graphics.drawLines=(x,y,points)=>tips.push(points);
    target.x=0;
    guide.tick(1,layout,0,target);
    assert.equal(guide.node.x+pointer.x+tips.at(-1)[2],64);
    target.x=300;
    target.name='button:开始守村'; target.size(120,120);
    guide.tick(1,layout,.3,target);
    assert.equal(rounds.length,0);
    assert.deepEqual(rings.at(-1).slice(0,4),[292,1012,136,136]);
    assert.deepEqual([target.x,target.y,target.width,target.height],[300,1020,120,120]);
    target.y=650;
    guide.tick(1,layout,0,target);
    assert(guide.node.y+guide.node.height<target.y-8);
    target.y=230;
    guide.tick(1,layout,0,target);
    assert(pointer.visible && pointer.scaleY===-1);
    assert(guide.node.y>target.y+target.height+8 && guide.node.y+guide.node.height<=layout.safeBottom);
    target.visible=false;guide.tick(1,layout,0,target);
    assert(guide.node.visible && !guide.spotlight.visible && !pointer.visible);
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

test('backpack grid keeps inventory and confirmation tied to the selected item', () => {
    const {game} = session(), view = panelView(game);
    learnPatrol(game.state);
    view.ui.image = imageNode;
    view.art.portraitId = () => 'portrait';
    game.state.legacy.bestNight = 13;
    grantTestHero(game.state, 'Hero:zhizhuo');
    const bag = {type:'backpack'};
    const contents = () => view.box.getChildByName('ScrollList').content;
    const row = id => contents().getChildByName('BackpackItem:' + id);
    const detail = id => contents().getChildByName('BackpackDetail:' + id);
    const use = id => detail(id).getChildByName('button:使用');
    const badge = (button, name) => button.getChildByName('buttonFace').getChildByName(name);
    const { itemActionHints } = require(path.join(compiled, 'view/panels/ItemPanels.js'));
    const { ICE_AMMO_OFFER } = require(path.join(compiled, 'config/ShopConfig.js'));
    const hasText = (node, text) => node.children.some(child => child.text?.includes(text));
    game.state.gate = 160;
    game.villageItems.saveItems({liang_essence:2, airdrop_pager:2, gate_kit:2, future_item:1});
    view.open(bag);
    assert(itemActionHints(game,game.state,false).backpack);
    assert(!itemActionHints(game,game.state,true).backpack);
    assert(row('gate_kit').getChildByName('BackpackUseHint'));
    assert.equal(row('gate_kit').y, row('liang_essence').y);
    assert.notEqual(row('future_item').y, row('liang_essence').y);
    row('future_item').event('click');
    assert(hasText(detail('future_item'), '库存已保留'));
    assert(!use('future_item'));
    row('airdrop_pager').event('click');
    assert(!use('airdrop_pager'));
    row('gate_kit').event('click');
    use('gate_kit').event('click');
    assert.equal(view.current.type, 'spendConfirm');
    assert.equal(game.state.gate,160);
    assert.equal(game.villageItems.backpack().items.gate_kit,2);
    view.box.getChildByName('button:取消').event('click');
    assert.equal(view.current, bag);
    use('gate_kit').event('click');
    const confirm = view.box.getChildByName('button:确认使用');
    confirm.event('click');
    confirm.event('click');
    assert.equal(game.state.gate,200);
    assert.equal(game.villageItems.backpack().items.gate_kit,1);
    view.refresh();
    assert(hasText(row('gate_kit'), '×1'));
    assert(hasText(detail('gate_kit'), '城门已完好'));
    assert(!use('gate_kit').handlers.click);
    assert(!badge(use('gate_kit'), 'BackpackUseHint'));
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
    delete game.state.heroCards.living['Hero:zhizhuo'];
    view.refresh();
    assert(!contents().children.some(child=>child.name.startsWith('EssenceTarget:')));
    assert(!itemActionHints(game,game.state,false).backpack);
    assert(hasText(detail('liang_essence'), '暂无在世英雄'));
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
    const pages = [tab('消耗品'),tab('战斗道具'),tab('弹药'),view.box.getChildByName('OpenCardShop')];
    assert(pages.every(button => button.width === pages[0].width));
    assert.equal(pages[0].x,view.box.width-pages[3].x-pages[3].width);
    for (const page of pages) {
        const face = page.getChildByName('buttonFace');
        const icon = face.getChildByName('buttonIcon'), label = face.getChildByName('buttonText');
        assert(icon.x >= 0 && icon.x + icon.width < label.x);
        assert.equal(icon.x, page.width - label.x - label.width);
    }
    tab('战斗道具').event('click');
    assert.deepEqual(rows().content.children.map(row=>row.name),['ShopProduct:airdrop_pager','ShopProduct:rewind_tape','ShopProduct:father_permit','ShopProduct:xuchao_call']);
    tab('消耗品').event('click');
    assert.deepEqual(rows().content.children.map(row => row.name), ['ShopProduct:handa_night', 'ShopProduct:monster_incense', 'ShopProduct:favor_envelope',
        'ShopProduct:village_horn', 'ShopProduct:liang_essence']);
    const nodes = n => [n, ...n.children.flatMap(nodes)];
    const before = canonical(s);
    assert.equal(rows().maximum, 0);
    for (const {name} of rows().content.children) {
        const id = name.split(':')[1];
        rows().content.getChildByName(name).event('click');
        assert.equal(view.current, shop);
        assert(nodes(view.box.getChildByName('ShopStall')).some(n => n.text === ITEMS[id].name));
        assert.equal(canonical(s), before);
        tab('详情').event('click');
        assert.equal(view.current.id, id);
        assert(nodes(view.box).some(n => n.text === ITEMS[id].description));
        assert(!tab('确认购买'));
        view.box.getChildByName('PanelBack').event('click');
        assert.equal(view.current, shop);
    }
    assert(tabBadge('弹药') && !tabBadge('消耗品'));
    const safeBottom = view.layout.safeBottom;
    view.layout.safeBottom = 620;
    view.refresh();
    assert(rows().maximum > 0, '短屏可以滚到第五件消耗品');
    rows().setOffset(rows().maximum);
    assert(rows().content.getChildByName('ShopProduct:liang_essence'));
    rows().setOffset(0);
    tab('弹药').event('click');
    assert.equal(rows().offset, 0);
    assert(!tabBadge('弹药'));
    rows().setOffset(40);
    tab('消耗品').event('click');
    assert.equal(rows().offset, 0);
    tab('弹药').event('click');
    assert.equal(rows().offset, 40);
    rows().setOffset(0);
    tab('消耗品').event('click');
    view.layout.safeBottom = safeBottom;
    tab('弹药').event('click');
    assert.deepEqual(rows().content.children.map(row => row.name), ['ShopProduct:ice_ammo', 'ShopProduct:bamboo_ammo', 'ShopProduct:pea_ammo', 'ShopProduct:starfruit_ammo', 'ShopProduct:popcorn_ammo']);
    rows().setOffset(rows().maximum);
    assert(rows().content.getChildByName('ShopProduct:popcorn_ammo'));
    rows().setOffset(0);
    const hasText = (node, text) => node.text === text || node.children.some(child => hasText(child, text));
    const effect = ITEMS.ice_ammo.description;
    const shelf = rows().content.getChildByName('ShopProduct:ice_ammo');
    assert(shelf.mouseEnabled && !shelf.getChildByName('button:补给 10 场'));
    assert.equal(rows().maximum, 0);
    assert(rows().y + rows().height < view.box.getChildByName('ShopProductEffect').y);
    tab('详情').event('click');
    assert(nodes(view.box).some(n => n.text?.startsWith(effect)));
    assert(!tab('确认补给'));
    view.box.getChildByName('PanelBack').event('click');
    tab('补给 10 场').event('click');
    assert.equal(view.current.type, 'itemOffer');
    assert.equal(game.state.coins, ICE_AMMO_OFFER.coins);
    assert(!game.state.iceAmmoUnlocked);
    const benefit = view.box.getChildByName('ConfirmBenefit'), cost = view.box.getChildByName('ShopOfferPrice');
    assert(hasText(benefit, '补给 10 场'));
    assert(hasText(benefit, '同种弹药全村共享\n每场首次开火扣 1 场'));
    assert(benefit.x + benefit.width < cost.x);
    assert(benefit.getChildByName(ITEMS.ice_ammo.icon).width <= 72);
    const coin = cost.getChildByName('ConfirmCoin'), price = cost.children.find(node => node.text === String(ICE_AMMO_OFFER.coins));
    assert.equal(price.fontSize, 46);
    assert.equal((coin.x + price.x + price.width) / 2, cost.width / 2);
    view.box.getChildByName('PanelBack').event('click');
    assert.equal(view.current, shop);
    assert.equal(rows().content.children[0].name, 'ShopProduct:ice_ammo');
    tab('补给 10 场').event('click');
    const confirm = view.box.getChildByName('button:确认补给');
    assert(confirm.y + confirm.height < view.box.height);
    assert(!confirm.getChildByName('buttonFace').getChildByName('ShopBuyHint'));
    assert(!view.box.children.some(child => child.getChildByName('ShopBuyHint')));
    confirm.event('click');
    assert(game.state.iceAmmoUnlocked);
    assert.equal(game.state.ammoSupply.SLOW, 10);
    view.open({ type: 'itemOffer', id: 'ice_ammo', back: shop });
    assert(hasText(view.box, '剩余 10 场'));
    assert(!view.box.getChildByName('ShopOfferPrice') && !view.box.getChildByName('button:确认补给'));
    view.box.getChildByName('PanelBack').event('click');
    assert.equal(view.current, shop);
    assert(!tab('补给 10 场') && !tab('剩余 10 场').mouseEnabled);
    tab('详情').event('click');
    assert(hasText(view.box, '剩余 10 场') && !tab('确认补给'));
    view.box.getChildByName('PanelBack').event('click');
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

test('daily tasks show victory conditions and mark only a usable item claim', () => {
    const {game} = session(), view = panelView(game), s = game.state;
    view.ui.image = imageNode;
    s.legacy.bestNight = 13;
    s.dailyTasks = {date:game.taskDate, tasks:[
        {kind:'win', goal:2, progress:2, reward:'gate_kit', claimed:false},
        {kind:'gateHealth', goal:70, progress:0, reward:'airdrop_pager', claimed:false},
        {kind:'houseBuild', goal:1, progress:0, reward:'liang_essence', claimed:false}
    ]};
    view.open({type:'dailyTasks'});
    const win = () => view.box.getChildByName('DailyTask:win');
    assertCellBadge(win(), 'ClaimRewardHint');
    assert(view.box.getChildByName('DailyTask:gateHealth').children.some(n=>n.text==='守胜 · 耐久 ≥ 70%'));
    assert(win().getChildByName('button:领取'));
    assert(!view.box.getChildByName('DailyTask:gateHealth').getChildByName('button:领取'));
    for (const [kind, expected] of [['win', '2/2'], ['gateHealth', '0/1'], ['houseBuild', '0/1']]) {
        const card = view.box.getChildByName('DailyTask:' + kind);
        const area = card.getChildByName('TaskProgress');
        const progress = area;
        assert.equal(progress.text, expected);
        assert.equal(progress.valign, 'middle');
        assert.equal(progress.align, 'center');
        assert(progress.height >= 36);
        for (const key of ['TaskTitle', 'TaskCondition', 'TaskProgress']) {
            const node = card.getChildByName(key);
            if (!node) continue;
            assert.equal(node.align, 'center');
            assert.equal(node.x + node.width / 2, card.width / 2);
        }
        const icon = card.getChildByName('TaskRewardIcon'), reward = card.getChildByName('TaskRewardName');
        assert.equal(reward.text, {win:'修门工具',gateHealth:'老六的 BP 机',houseBuild:'靓哥的精华'}[kind]);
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
    game.villageItems.saveItems({ gate_kit: 1, liang_essence: 1 });
    game.useEssence(game.state.selectedHeroes[0]);
    assert.equal(game.villageItems.backpack().items.liang_essence, undefined);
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

test('备战只显示一个装备位，预览不改携带，购买回来刷新库存，换阵后重验条件', () => {
    const { game } = session(), view = preparationView(game);
    const { setTestWave } = require(path.join(compiled, 'game/TestTools.js'));
    const { PAGER, REWIND, PERMIT } = require(path.join(compiled, 'config/ShopConfig.js'));
    const nodes = node => [node, ...node.children.flatMap(nodes)];
    const find = name => nodes(view.box).find(n => n.name === name);
    const click = name => { assert(find(name)?.mouseEnabled, name); find(name).event('click'); };
    const text = value => nodes(view.box).find(n => n.text === value);
    prepareTestOpening(game.state);
    const start = { type: 'start' };
    const stock = { [PAGER.id]:2, [PERMIT.id]:1 };
    game.villageItems.saveItems(stock);
    for (const [day, count] of [[7,1],[13,2],[19,3]]) {
        setTestWave(game.state,day);
        view.open(start);
        assert.equal(nodes(view.box).filter(n => n.name === 'BattleItemPreparation').length, 1);
        assert(!text('淡紫儿') && !find('PatrolDetails') && !find('PatrolActionDot'));
        const heads = ['战技','道具'].map(text);
        assert(heads.every(n => n.align === 'center' && n.width === n.parent.parent.width && n.y === heads[0].y));
        const actions = heads.map(n => n.parent.parent);
        assert(actions.every(n => n.y === actions[0].y && n.height === actions[0].height));
        assert.equal(actions[1].parent.x - actions[0].width, 12);
        assert.equal(actions[1].parent.x + actions[1].width, actions[0].parent.width);
        const pack = find('icon_backpack');
        assert.equal(pack.x + pack.width / 2, actions[1].width / 2);
        click('BattleItemSelect');
        const cards = nodes(view.box).filter(n => n.name.startsWith('BattleItem:'));
        assert.equal(cards.length,count);
        assert.equal(cards[0].x + cards.at(-1).x + cards[0].width, 600);
        assert(!find('button:全部 ' + count));
        click('PanelBack');
        assert.equal(view.current, start);
    }
    assert(find('icon_backpack') && !find('BattleItemEquipped'));
    click('BattleItemSelect');
    click('BattleItem:' + PERMIT.id);
    assert(text('需先装配两种不同的战技') && !find('button:条件不足').mouseEnabled);
    click('BattleItem:' + PAGER.id);
    click('button:确认携带');
    click('BattleItemSelect');
    click('BattleItem:' + REWIND.id);
    click('PanelBack');
    assert.equal(start.battleItem,PAGER.id);
    assert(find('BattleItemEquipped'));
    click('BattleItemSelect');
    click('BattleItem:' + REWIND.id);
    const picker = view.current;
    click('button:去购买');
    assert.equal(view.current.type,'itemOffer');
    assert.equal(view.current.id,REWIND.id);
    assert.equal(view.current.back, picker);
    game.villageItems.saveItems({...stock,[REWIND.id]:1});
    view.open(picker,true);
    assert.equal(picker.preview,REWIND.id);
    assert.equal(start.battleItem,PAGER.id);
    click('button:确认携带');
    assert.equal(start.battleItem,REWIND.id);
    game.state.selectedHeroes = [];
    view.refresh();
    assert.equal(start.battleItem,REWIND.id);
    click('BattleItemSelect');
    click('BattleItem:' + PAGER.id);
    assert(text('需先选择出战英雄') && !find('button:条件不足').mouseEnabled);
    click('PanelBack');
    game.state.tactics.extraSlots = ['BAIYILIANG_RAGE'];
    view.refresh();
    click('BattleItemSelect');
    click('BattleItem:' + PERMIT.id);
    click('button:确认携带');
    assert.equal(start.battleItem, PERMIT.id);
    game.state.tactics.extraSlots = [null];
    view.refresh();
    assert.equal(start.battleItem, undefined);
    game.villageItems.backpack = () => { throw Error('unreadable'); };
    view.refresh();
    assert(text('背包读取失败') && !find('BattleItemSelect').mouseEnabled);
});

test('战斗道具网格最多三行，筛选不挪动详情或操作，长列表可定位，空列表不可确认', () => {
    const { game } = session(), view = panelView(game);
    const { drawBattleItemPicker, battleItemOptions, BATTLE_ITEM_PICKER } = require(path.join(compiled, 'view/panels/BattleItemPicker.js'));
    const { PAGER } = require(path.join(compiled, 'config/ShopConfig.js'));
    const [base] = battleItemOptions(20, { [PAGER.id]:1 }, true, true);
    const nodes = node => [node,...node.children.flatMap(nodes)];
    const find = name => nodes(view.box).find(n => n.name === name);
    const panel = view.current = { type:BATTLE_ITEM_PICKER, back:{type:'start'} };
    view.ui.image = imageNode;
    let data;
    view.refresh = () => drawBattleItemPicker(view,panel,1190,data,true);
    for (const n of [3,4,6,7,12,13,30,60]) {
        data = Array.from({length:n},(_,i) => ({...base, id:'example'+i, ready:i<6, stock:i<6?1:0}));
        view.refresh();
        const list = find('ScrollList');
        const first = find('BattleItem:example0'), next = find('BattleItem:example'+(n<=6?3:4));
        if (next) assert(next.parent.y > first.parent.y);
        assert.equal(list.maximum>0,n>12);
        assert.equal(!!find('button:全部 '+n),n>12);
        assert(!nodes(view.box).some(n => /搜索|滑动查看更多/.test(n.text)));
    }
    const fixedY = find('button:确认携带').y;
    const list = find('ScrollList');
    const locate = nodes(view.box).find(n => n.text === '定位所选');
    assert(!locate.visible);
    list.setOffset(list.maximum);
    assert(locate.visible && find('BattleItem:example59'));
    assert.equal(find('button:确认携带').y, fixedY);
    locate.event('click');
    assert.equal(panel.scroll,0);
    find('button:可带 6').event('click');
    assert(panel.onlyAvailable && !find('BattleItem:example6'));
    assert.equal(find('button:确认携带').y, fixedY);
    data.forEach(item => { item.ready = false; item.stock = 0; });
    view.refresh();
    assert(!find('button:确认携带').mouseEnabled);
    find('button:查看全部').event('click');
    assert(!panel.onlyAvailable && find('button:去购买').mouseEnabled);
    drawBattleItemPicker(view,panel,650,data,true);
    assert(view.box.height < 650 && find('ScrollList').height >= find('BattleItem:example0').height);
});

test('战斗道具从备战到左侧竹匾，暂停不可用，使用后重绘不补位', () => {
    const { game } = session(), view = preparationView(game);
    const { setTestWave } = require(path.join(compiled, 'game/TestTools.js'));
    const { PAGER } = require(path.join(compiled, 'config/ShopConfig.js'));
    const nodes = node => [node, ...node.children.flatMap(nodes)];
    const find = name => nodes(view.box).find(n => n.name === name);
    prepareTestOpening(game.state);
    view.open({type:'start'});
    assert(!find('BattleItemPreparation'));
    view.close();
    setTestWave(game.state,7);
    game.villageItems.saveItems({[PAGER.id]:2});
    const start = {type:'start'};
    view.open(start);
    assert(find('BattleItemSelect').mouseEnabled);
    find('BattleItemSelect').event('click');
    assert.equal(view.current.back,start);
    assert.equal(start.battleItem,undefined);
    find('button:确认携带').event('click');
    assert.equal(start.battleItem,PAGER.id);
    find('BattleItemSelect').event('click');
    find('button:不携带').event('click');
    assert.equal(start.battleItem,undefined);
    find('BattleItemSelect').event('click');
    find('button:确认携带').event('click');
    find('button:开始守村').event('click');
    assert.ok(game.battle, game.error);
    const layout = {mapTop:280,footerTop:980,gateY:680,height:1280,safeTop:0,dateY:42,resourcesY:124,worldY:y=>y};
    const anchors = {towerAnchor:i=>PADS[i],gateAnchor:()=>({x:360,y:680})};
    const hud = new GameHud(game,view.art,view.ui,view,()=>{});
    const draw = () => { hud.clear(); hud.draw(game.state,layout,{pads:PADS},anchors); hud.update(); };
    const slot = () => hud.node.getChildByName('BattleItemSlot');
    game.changed = draw;
    draw();
    assert(slot().x + slot().width < 260);
    game.pause('USER'); hud.update();
    assert.equal(slot().mouseEnabled,false);
    game.resume('USER'); hud.update();
    assert(slot().mouseEnabled);
    slot().event('click');
    assert(game.battle.battleItemUsed);
    draw();
    assert.equal(slot(),undefined);
});

test('货架选中和翻页只改变展示，锁定商品可看详情，余额不足不能确认', () => {
    const { game } = session(), view = panelView(game), s = game.state;
    const { REWIND, HANDA_NIGHT } = require(path.join(compiled, 'config/ShopConfig'));
    view.ui.image = imageNode;
    s.coins = 0;
    s.handaNightReady = true;
    const shop = {type:'shop', tab:1};
    const nodes = n => [n, ...n.children.flatMap(nodes)];
    const find = name => nodes(view.box).find(n => n.name === name);
    const click = name => find(name).event('click');
    const before = canonical(s);
    view.open(shop);
    click('ShopProduct:' + REWIND.id);
    assert(!find('button:未解锁').mouseEnabled);
    const y = find('ShopDisplay').y;
    view.advance(.4);
    assert.notEqual(find('ShopDisplay').y, y);
    click('button:详情');
    assert(nodes(view.box).some(n => n.text?.includes('守住第 ' + REWIND.unlockWaves + ' 波后可购买')));
    assert(!find('button:确认购买'));
    click('PanelBack');
    click('button:消耗品');
    assert.match(find('ShopProductEffect').text, /已生效/);
    click('button:购买');
    assert.equal(view.current.id, HANDA_NIGHT.id);
    assert(!find('button:确认购买').mouseEnabled);
    click('PanelBack');
    click('button:战斗道具');
    assert.match(find('ShopProductEffect').text, /小怪退/);
    assert.equal(canonical(s), before);
});
