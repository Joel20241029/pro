const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const build = process.env.DAIDAI_TEST_BUILD;

// 仅模拟显示树与字宽，正式字形对齐和图集取样使用 Laya 预览核对。
class Sprite {
    name = ""; children = []; visible = true;
    graphics = { drawRoundRect() {}, drawLine() {}, drawCircle() {} };
    pos(x, y) { this.x = x; this.y = y; return this; }
    size(width, height) { this.width = width; this.height = height; return this; }
    scale(x, y) { this.scaleX = x; this.scaleY = y; return this; }
    pivot(x, y) { this.pivotX = x; this.pivotY = y; return this; }
    addChild(node) { this.children.push(node); node.parent = this; return node; }
    getChildByName(name) { return this.children.find(c => c.name === name); }
    get numChildren() { return this.children.length; }
    setChildIndex(node, index) { this.children.splice(this.children.indexOf(node), 1); this.children.splice(index, 0, node); }
}
class Text extends Sprite {
    static SHRINK = "shrink";
    get textWidth() { return [...this.text].reduce((w, c) => w + this.fontSize * (c.charCodeAt(0) < 128 ? .58 : 1), 0); }
}
global.Laya = { Sprite, Text };
const { drawPeople, updatePeople } = require(path.join(build, "view/panels/PeoplePanels"));
const { UiWidgets } = require(path.join(build, "view/UiWidgets"));
const { initialPopulation, populationCounts, settlePopulation } = require(path.join(build, "game/Population"));
const { RESIDENTIAL } = require(path.join(build, "config/RuleConfig"));
const { residentialCost } = require(path.join(build, "game/Growth"));
const all = n => [n, ...n.children.flatMap(all)];

function fixture(wins) {
    const state = { houses: 1, population: initialPopulation(), stats: { births: 0, retirees: 0 }, legacy: { births: 0, retirees: 0 },
        day: 1, completed: 0, coins: 120, phase: "DAY" };
    while (state.completed < wins) {
        settlePopulation(state, populationCounts(state));
        state.day++; state.completed++;
    }
    const game = { state, pauses: new Set(["CHOICE"]), saves: { pending: null }, dailyRationDate: null };
    const art = { panel() {}, get: id => id, contentBounds: () => ({ rect: { w: 64, h: 64 }, sourceSize: { w: 64, h: 64 }, trimOffset: { x: 0, y: 0 } }) };
    const ui = new UiWidgets(art, () => {});
    ui.bindClick = (button, action) => { button.click = action; };
    const p = { type: "people" };
    const ctx = { ui, art, game, current: p, modal(title, _, close, size) {
        const box = this.box = new Sprite().size(size.width, size.height);
        ui.label(box, title, 0, 0, 360, 38, "#fff9e9", true, 52).name = "PanelHeaderTitle";
        if (close) ui.button(box, "×", 588, 30, 52, () => {}, "#a23f31", 52);
        return box;
    } };
    return { ctx, p, state, render() { drawPeople(ctx, state, p); return all(ctx.box); } };
}

test("第四胜实际收支、静态小院与领取按钮使用同一份数据，领完不再更新星光", () => {
    const { ctx, p, state, render } = fixture(4);
    const nodes = render(), labels = nodes.map(n => n.text);
    for (const text of ["村民", "8/8", "已住满", "每人每夜消耗", "每夜消耗", "+24", "−8", "+16", "69", "一键领取"]) assert(labels.includes(text), text);
    assert(!labels.some(text => text?.includes("尔币")));
    assert.equal(nodes.find(n => n.name === "LaborCoin").width, 50);
    for (const id of ["icon_population", "hd_blue_down_idle", "hd_red_down_idle", "hd_elder_chair", "hd_baby_idle_1"])
        assert.equal(nodes.filter(n => n.texture === id).length, 1);
    const beam = nodes.find(n => n.texture === "resident_panel_beam"), start = beam.x;
    updatePeople(ctx, p, .2);
    assert.notEqual(beam.x, start);
    const mid = beam.x;
    ctx.game.pauses.add("BACKGROUND");
    updatePeople(ctx, p, .2);
    assert.equal(beam.x, mid);
    ctx.game.pauses.delete("BACKGROUND");
    let claims = 0;
    ctx.game.claimLabor = () => { claims++; state.population.pending = 0; };
    nodes.find(n => n.name === "button:一键领取").click();
    const paid = render();
    assert.equal(claims, 1);
    assert.equal(paid.find(n => n.name === "button:已领取").click, undefined);
    assert(!paid.some(n => n.texture === "resident_panel_beam"));
    updatePeople(ctx, p, .2);
    assert.equal(beam.x, mid);
});

test("新村、余额不足和大容量的扩建确认只走住房命令，余额与价格完整显示", () => {
    const { ctx, state, render } = fixture(0);
    state.coins = 0;
    const start = render();
    assert.equal(start.find(n => n.name === "button:待劳作").click, undefined);
    assert.equal(start.find(n => n.name === "button:扩建 +1").click, undefined);
    for (const total of [100, 8888, 1000000]) {
        state.houses = 1 + (total - RESIDENTIAL.initialCapacity) / RESIDENTIAL.capacityPerLevel;
        state.population.ages.fill(0);
        state.population.ages[2] = total;
        state.population.pending = total * 100;
        state.coins = 10000000;
        const nodes = render(), expected = residentialCost(state.houses).coins;
        for (const value of [`${total}/${total}`, String(expected), String(state.population.pending)]) {
            const label = nodes.find(n => n.text === value);
            assert(label && label.textWidth <= label.width, value);
            const frame = label.parent.name === "buttonFace" ? label.parent.parent : label.parent;
            assert(label.x >= 0 && label.x + label.width <= frame.width, value);
        }
        let command;
        ctx.send = c => { command = c; };
        ctx.confirmSpend = (quote, commit) => { assert.equal(quote.coins, expected); commit(); };
        nodes.find(n => n.name === "button:扩建 +1").click();
        assert.deepEqual(command, { type: "BUILD", kind: "HOUSE" });
    }
});
