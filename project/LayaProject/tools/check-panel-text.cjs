/** 用测试编译目录和真实 Laya 字形检查面板，不读本地存档。运行方式见 doc/tech/53。 */
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const build = process.env.DAIDAI_TEST_BUILD;
const libs = process.env.LAYA_LIBS;
if (!build || !libs) throw Error('需要 DAIDAI_TEST_BUILD 和 LAYA_LIBS');

// 每份 CommonJS 模块只执行一次，依赖路径相对于编译产物。
const modules = [];
for (const file of fs.readdirSync(build, { recursive: true })) {
    if (!file.endsWith('.js')) continue;
    const id = file.slice(0, -3);
    const body = fs.readFileSync(path.join(build, file), 'utf8').replace(/require\("([.][^"]+)"\)/g,
        (_, from) => 'require(' + JSON.stringify(path.join(path.dirname(id), from)) + ')');
    modules.push(JSON.stringify(id) + ':function(exports,require){\n' + body + '\n}');
}
const bundle = 'const modules={' + modules.join(',\n') + '}, loaded={};' +
    'function require(id){if(!loaded[id])modules[id](loaded[id]={},require);return loaded[id]}';

// 在 Playwright 页面内执行。只比较同一滚动层，避免把已裁掉的列表行算成压住固定按钮。
async function inspect({ width, height, top, bottom }) {
    const { GameView } = require('view/GameView');
    const { GameSession } = require('game/GameSession');
    const { SaveStore } = require('storage/SaveStore');
    const { SpriteFrames } = require('view/SpriteFrames');
    const { ResourcePreparation } = require('platform/ResourcePreparation');
    const tools = require('game/TestTools');
    const { TACTICS } = require('config/TacticConfig');
    const { HERO_CARD_ROSTER } = require('config/HeroCardConfig');
    const { SHOP_PRODUCTS } = require('config/ShopConfig');
    const { BATTLE_ITEM_PICKER, battleItemOptions } = require('view/panels/BattleItemPicker');
    const { GUIDE_CHAPTERS } = require('view/GameGuide');
    const { SPECIAL_IDS, SPECIAL } = require('config/SpecialNightConfig');
    const memory = new Map();
    const platform = {
        window: { windowWidth: width, windowHeight: height, statusBarHeight: top,
            safeArea: { left: 0, right: width, top, bottom: height - bottom } },
        menu: { left: width - 95, right: width - 7, top: top + 5, bottom: top + 37, width: 88, height: 32 },
        read: k => memory.get(k) ?? null, write: (k, v) => memory.set(k, v), remove: k => memory.delete(k)
    };
    await Laya.init(720, Math.round(720 * height / width));
    const art = new SpriteFrames();
    const resources = new ResourcePreparation({ decode: stage => art.loadStage(stage), release() {} });
    for (const stage of ['village', 'night']) if (!await resources.ensure(stage)) throw Error(stage);
    // 选一个已解锁各系统的村庄，损坏城门以覆盖两种修复按钮。
    const store = new SaveStore(platform), game = new GameSession(store, () => '2026-12-16', true);
    const village = require('game/VillageRules').createGame(42);
    tools.prepareTestOpening(village);
    tools.setTestWave(village, 72);
    village.legacy.lastRationDate = game.taskDate;
    store.inspect();
    game.submit(village);
    game.enter();
    const s = game.state;
    tools.grantTestHeroes(s);
    tools.grantTestSkills(s);
    tools.grantTestSystems(s);
    s.gate = 65;
    s.population.pending = 69;
    s.selectedHeroes = HERO_CARD_ROSTER.slice(0, 3).map(hero => hero.actorId);
    const view = new GameView(game, art, platform, () => {}, resources);
    Laya.stage.addChild(view.root);
    const panels = view.panels, canvas = document.createElement('canvas').getContext('2d');
    const collisions = [], small = new Set();
    let samples = 0;
    function measure(key) {
        samples++;
        const lines = [], lists = [];
        function visit(node, list) {
            if (!node.visible) return;
            if (node.name === 'ScrollList') {
                list = node;
                if (list.virtualRows && list.maximum > 0) lists.push(list);
            }
            for (let i = 0; i < node.numChildren; i++) visit(node.getChildAt(i), list);
            if (!(node instanceof Laya.Text) || !node.text) return;
            node.typeset();
            const scale = node.localToGlobal(new Laya.Point(0, 1)).y - node.localToGlobal(new Laya.Point()).y;
            for (const cmd of node.graphics.cmds) {
                if (!(cmd instanceof Laya.FillTextCmd) || !cmd.text?.trim()) continue;
                const size = cmd.fontSize;
                // 720 逻辑像素画布。小字列作人工复核，避免把刻意缩小的角标误判为重叠。
                if (size < 19) small.add(cmd.text + ' (' + size + ')');
                canvas.font = (cmd.bold ? 'bold ' : '') + size + 'px ' + cmd.fontFamily;
                canvas.textBaseline = 'middle';
                const ink = canvas.measureText(cmd.text);
                const p = node.localToGlobal(new Laya.Point(cmd.x, cmd.y + size / 2));
                const left = p.x - ink.actualBoundingBoxLeft * scale, right = p.x + ink.actualBoundingBoxRight * scale;
                const y1 = p.y - ink.actualBoundingBoxAscent * scale, y2 = p.y + ink.actualBoundingBoxDescent * scale;
                // 预留 1.5 像素抗锯齿误差，同一行的相邻富文本不相互报警。
                for (const line of lines) if (list === line.list && Math.min(right, line.right) - Math.max(left, line.left) > 1.5 &&
                    Math.min(y2, line.y2) - Math.max(y1, line.y1) > 1.5) collisions.push([key, line.text, cmd.text]);
                lines.push({ list, left, right, y1, y2, text: cmd.text });
            }
        }
        visit(view.overlay, null);
        if (!lines.length) throw Error(key + ' 没有渲染文字');
        return lists;
    }
    function render(type, options = {}, state = s) {
        panels.current = { type, ...options };
        panels.redraw(() => panels.draw(state, panels.current));
        panels.advance(0.5);
        const key = type + JSON.stringify(options);
        for (const list of measure(key)) {
            for (let offset = list.height; offset < list.maximum + list.height; offset += list.height) {
                list.setOffset(Math.min(offset, list.maximum));
                measure(key + '@' + offset);
            }
        }
    }
    for (const type of ['people','gate','start','nightDetails','patrol','dailyTasks','settings','backpack','heroCommittee',
        'tactics','laohu521','chickenStreak','xuyongExpress']) render(type);
    for (const { id } of battleItemOptions(s.completed, {}, true, true)) {
        render(BATTLE_ITEM_PICKER, { preview: id, back: { type: 'start' } });
    }
    for (const id of SPECIAL_IDS) {
        const day = s.day + 1;
        const wave = require('game/SpecialWave').specialWave(day, { id, seed: 982, rule: SPECIAL.rule },
            require('game/WaveDifficulty').waveDifficulty(day, s.wave.rhythm));
        for (const type of ['start', 'nightDetails']) render(type, {}, { ...s, day, completed: day - 1, wave: { ...s.wave, ...wave } });
    }
    for (const { actorId } of HERO_CARD_ROSTER) {
        render('start', {}, { ...s, selectedHeroes: [actorId] });
        for (const tab of [0, 1]) render('heroCommittee', { heroPreview: actorId, tab });
    }
    for (const { id } of TACTICS) for (const tab of [0, 1, 2]) render('tactics', { preview: id, tab });
    const { battleItemUnlock } = require('config/ShopConfig');
    const { SHOP_PAGES, SHOP_DRAW_TAB } = require('view/panels/CardDrawNavigation');
    const shopSelection = [];
    for (const { id, ammo } of SHOP_PRODUCTS) {
        render('itemOffer', { id });
        render('itemOffer', { id, shopDetails: true, back: { type: 'shop' } });
        const tab = SHOP_PAGES.indexOf(battleItemUnlock(id) !== undefined ? 'battle' : ammo ? 'ammo' : 'items');
        shopSelection[tab] = (shopSelection[tab] ?? -1) + 1;
        render('shop', { tab, shopSelection: [...shopSelection] }, { ...s, coins: 999999 });
    }
    for (const page of ['heroes', 'patrol', 'tactics'])
        render('shop', { tab: SHOP_DRAW_TAB, shopCatalog: { page, scroll: {} } });
    render('shop', { tab: SHOP_PAGES.indexOf('battle') }, { ...s, completed: 0 });
    for (const id of Object.keys(s.ammoLevels)) render('towerAmmo', { id, index: 0 });
    GUIDE_CHAPTERS.forEach(({ sections }, tab) => sections.forEach((_, index) => render('guide', { tab, index })));
    return { width, samples, collisions, small: [...small] };
}

(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_BIN, args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
    try {
        for (const screen of [{ width: 320, height: 568, top: 20, bottom: 0 }, { width: 390, height: 844, top: 47, bottom: 34 }]) {
            const page = await browser.newPage({ viewport: { width: 720, height: Math.round(720 * screen.height / screen.width) } });
            await page.route('**/*', route => {
                const url = new URL(route.request().url()), file = url.pathname;
                if (url.hostname !== 'preview.local') return route.abort();
                if (file === '/') return route.fulfill({ contentType: 'text/html', body:
                    '<!doctype html><meta charset="utf-8"><script src="/laya.core.js"></script><script src="/laya.webgl_2D.js"></script><script src="/game.js"></script>' });
                if (file === '/game.js') return route.fulfill({ contentType: 'application/javascript', body: bundle });
                return route.fulfill({ path: path.join(file.startsWith('/laya.') ? libs : path.join(__dirname, '../assets'), file) });
            });
            await page.goto('http://preview.local/');
            const report = await page.evaluate(inspect, screen);
            console.log(JSON.stringify(report));
            if (report.collisions.length) process.exitCode = 1;
            await page.close();
        }
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
