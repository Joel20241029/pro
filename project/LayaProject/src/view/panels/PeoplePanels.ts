import { POPULATION, RESIDENTIAL, RULE } from "../../config/RuleConfig";
import type { GameState } from "../../game/GameState";
import { residentialCost, residentialUpgradeReason } from "../../game/Growth";
import { populationCounts, populationHint } from "../../game/Population";
import { capacity } from "../../game/VillageQueries";
import { actionHintsBlocked } from "../ActionHints";
import { C, UI } from "../UiTheme";
import type { UiWidgets } from "../UiWidgets";
import { houseExpansionSpend } from "./BuildingPanels";
import { LaborGlow } from "./LaborGlow";
import type { Panel, PanelContext } from "./PanelContext";

const highlights = new WeakMap<Panel, LaborGlow>();

/** 第四版以字形可见中心对齐。描边、按钮下沿及字形的少量光学补偿不计入点击范围。 */
function center(ui: UiWidgets, label: Laya.Text, x: number, y: number, dx = 0, dy = 1) {
    label.align = "center";
    label.valign = "middle";
    label.wordWrap = false;
    label.overflow = Laya.Text.SHRINK;
    label.pos(Math.round(x - label.width / 2) + dx, Math.round(y - ui.glyphInk(label).center) - dy);
}

function text(value: string | number, size: number, color = C.ink, gap = 0, bold = true, dx = 0, dy = 1) {
    return { value: String(value), size, color, gap, bold, dx, dy };
}
function coin(size: number, gap = 0, name = "") {
    return { id: "icon_coin", size, gap, name };
}
type Part = ReturnType<typeof text> | ReturnType<typeof coin>;

/** 币图与数字共同居中。人数、价格、累计余额变长时保留完整数值，按可用空间缩排。 */
function row(ui: UiWidgets, parent: Laya.Sprite, cx: number, cy: number, width: number, ...parts: Part[]) {
    let fixed = 0, content = 0;
    const positions = parts.map(part => {
        fixed += part.gap;
        if ("id" in part) {
            fixed += part.size;
            const image = ui.image(parent, part.id, 0, 0, part.size);
            image.name = part.name;
            return { image, part };
        }
        const label = ui.label(parent, part.value, 0, 0, 1024, part.size, part.color, part.bold, part.size + 24);
        label.wordWrap = false;
        label.fontSize = part.size;
        const advance = Math.ceil(label.textWidth);
        content += advance;
        return { label, part, advance };
    });
    const scale = Math.min(1, (width - fixed) / content);
    let x = cx - (fixed + content * scale) / 2;
    for (const item of positions) {
        x += item.part.gap;
        if ("image" in item) {
            item.image.pos(Math.round(x), Math.round(cy - item.part.size / 2));
            x += item.part.size;
        } else {
            const { label, advance, part } = item, span = advance * scale;
            label.width = span + 8;
            label.fontSize = Math.floor(part.size * scale);
            center(ui, label, x + span / 2, cy, part.dx, part.dy);
            x += span;
        }
    }
}

/** 小院仅在打开面板时组装静态图。所有角色的年龄和劳作均由人数标签表达。 */
function courtyard(ui: UiWidgets, box: Laya.Sprite, counts: ReturnType<typeof populationCounts>) {
    const frame = box.addChild(new Laya.Sprite()).pos(UI.inset, 214).size(600, 285);
    frame.graphics.drawRoundRect(0, 2, 600, 283, 22, 22, 22, 22, "#d0b484");
    const lawn = ui.image(frame, "resident_panel_lawn", 2, 2, 596, 277, false);
    const stage = lawn.addChild(new Laya.Sprite()).size(596, 277);
    const mask = new Laya.Sprite();
    mask.graphics.drawRoundRect(0, 0, 596, 277, 18, 18, 18, 18, "#ffffff");
    stage.mask = mask;
    ui.image(stage, "motion_house_body", 116, 47, 66, 64).alpha = .86;
    ui.image(stage, "yard_daisies", 157, 77, 46, 28);
    ui.image(stage, "yard_gold_blooms", 100, 76, 39, 26);
    for (const [x, y, width, flipped] of [[-36, 84, 167, 0], [107, 77, 153, 0], [350, 77, 146, 1], [475, 83, 146, 1]]) {
        const fence = ui.image(stage, "building_palisade_stone", x, y, width, 52);
        fence.alpha = .74;
        if (flipped) fence.pivot(width, 0).scale(-1, 1);
    }
    ui.image(stage, "yard_patch", 381, 75, 106, 64);
    ui.image(stage, "yard_peach", -37, -36, 145, 294);
    ui.image(stage, "yard_peach", 455, -48, 162, 325).pivot(162, 0).scale(-1, 1);
    for (const [id, x, y, w] of [
        ["yard_gold_blooms", -10, 204, 63], ["yard_sprig", 185, 174, 40], ["yard_daisies", 136, 195, 60],
        ["yard_sprig", 410, 191, 26], ["yard_gold_blooms", 388, 187, 46], ["yard_daisies", 547, 201, 74]
    ] as const) ui.image(stage, id, x, y, w, w * .7);
    const group = frame.addChild(new Laya.Sprite()).pos(2, 2).size(596, 277);
    for (const [x, y, w, angle] of [
        [103, 42, 13, 2], [167, 121, 12, -18], [422, 56, 12, -18], [489, 28, 10, 23], [193, 163, 12, 12],
        [402, 191, 11, -35], [188, 234, 13, -14], [368, 258, 13, -23], [299, 253, 8, 22]
    ]) ui.image(group, "yard_petal", x, y, w, w * .81).rotation = angle;
    for (const [x, y, w] of [[183, 131, 20], [411, 149, 16], [183, 216, 20], [379, 256, 23], [228, 258, 27]])
        ui.image(group, "yard_sprig", x, y, w, w * .7);
    for (const [x, y, w] of [[43, 146, 12], [164, 174, 9], [398, 112, 9], [568, 171, 13], [189, 51, 10], [464, 67, 8]])
        ui.image(group, "yard_glint", x, y, w);
    for (const [cx, cy, width] of [[100, 209, 102], [245, 187, 100], [353, 187, 101], [498, 211, 111]]) {
        const shadow = ui.image(group, "shadow_actor", cx - width / 2, cy - width * .2, width);
        shadow.scaleY = .4;
        shadow.alpha = .49;
    }
    ui.image(group, "hd_baby_idle_1", 46, 117, 108, 95);
    ui.image(group, "hd_elder_chair", 445, 102, 106, 112);
    ui.image(group, "hd_blue_down_idle", 178, 53, 133, 137);
    ui.image(group, "hd_red_down_idle", 292, 61, 122, 130);
    for (const [x, y, width, name, count, color] of [
        [28, 221, 145, "孩子", counts.young, C.timber],
        [214, 200, 168, "劳作", counts.workers, C.green],
        [425, 221, 145, "老人", counts.elder, C.timber]
    ] as const) {
        ui.image(group, "resident_panel_tag", x, y - 9, width, 58, false);
        row(ui, group, x + width / 2, y + 21.5, width - 18, text(name, 26), text(count, 27, color, 8, true, count === 1 ? 1 : 0), text("人", 26, C.ink, 8));
    }
    const border = frame.addChild(new Laya.Sprite());
    border.graphics.drawRoundRect(1, 1, 598, 279, 19, 19, 19, 19, null, "#b89c65", 2.5);
}

export function drawPeople(ctx: PanelContext, s: GameState, p: Panel) {
    const { ui } = ctx, counts = populationCounts(s), max = capacity(s);
    const canAct = s.phase === "DAY" && !actionHintsBlocked(ctx.game);
    const box = ctx.modal("村民", "", true, {
        width: UI.panelWidth, height: 886, headerControls: { centerY: 56, buttonSize: 52, right: 28 }
    }, [
        { title: "自动劳作", body: "守村成功后，按开战时的人数结算。每名劳作村民产出一份，全村每人都要扣生活费。下方分别是每人产出与消耗。",
            coinAmounts: [`+${POPULATION.earn}`, `−${POPULATION.upkeep}`] },
        { title: "人口成长", body: `村民自动配对。有空位时可以迎来孩子。孩子经过 ${RULE.growNights} 次胜利后成年，劳作 ${RULE.adultNights} 夜后退休，再过 ${RULE.elderNights} 次胜利离村。` },
        { title: "领取收益", body: "净收益可累计，关闭面板不会领取或丢失。点击「一键领取」才会入账。住满后可继续扩建，次数不限。" }
    ]);
    center(ui, box.getChildByName("PanelHeaderTitle") as Laya.Text, 334, 54, 0, 2);
    const close = box.getChildByName("button:×").getChildByName("buttonFace").getChildByName("buttonText") as Laya.Text;
    center(ui, close, 26, 24, 0, 2);
    ui.image(box, "resident_panel_grain", 202, 27, 84, 57, false);
    ui.image(box, "resident_panel_grain", 466, 27, 84, 57, false).scale(-1, 1);

    const pop = box.addChild(new Laya.Sprite()).pos(UI.inset, 108).size(600, 93);
    ui.image(pop, "icon_population", 2, 5, 82, 80);
    // 三位数起将整行让给实际人数和住房容量，避免与“已住满”标签相叠。
    const full = counts.total >= max && max < 100;
    row(ui, pop, full ? 160 : 208, 26, full ? 148 : 228, text("人口", 30, C.ink, 0, true, 1, 0), text(`${counts.total}/${max}`, 32, C.ink, 10, true, 0, 0));
    if (full) {
        const cap = pop.addChild(new Laya.Sprite()).pos(242, 6).size(90, 40);
        cap.graphics.drawRoundRect(0, 0, 90, 40, 16, 16, 16, 16, "#f9daa2");
        row(ui, cap, 45, 20, 84, text("已住满", 23, "#94511e", 0, true, -1, 2));
    }
    row(ui, pop, 208, 68, 232, text("每人每夜消耗", 25, C.muted, 0, false), coin(32, 11), text(POPULATION.upkeep, 27, C.timber, 6, true, 1));
    const reason = residentialUpgradeReason(s), cost = residentialCost(s.houses).coins;
    // 超过三位数时，按钮内改成上下两行，报价始终展示实际扩建费用。
    const stacked = cost >= 1000;
    const expand = ui.button(pop, `扩建 +${RESIDENTIAL.capacityPerLevel}`, 347, 4, 253,
        () => ctx.confirmSpend(houseExpansionSpend(s), () => ctx.send({ type: "BUILD", kind: "HOUSE" })),
        C.green, 84, canAct && !reason).getChildByName("buttonFace") as Laya.Sprite;
    const verb = expand.getChildByName("buttonText") as Laya.Text;
    verb.size(128, 60);
    verb.fontSize = stacked ? 25 : 29;
    center(ui, verb, stacked ? 126 : 70, stacked ? 22 : 39, 2, 2);
    if (!stacked) {
        expand.graphics.drawLine(139, 18, 139, 60, reason ? C.trim : "#719450", 2);
        expand.graphics.drawLine(141, 19, 141, 60, reason ? C.cream : "#c4df89", 1.5);
    }
    row(ui, expand, stacked ? 126 : 195, stacked ? 56 : 39, stacked ? 216 : 105, coin(stacked ? 32 : 38),
        text(cost, stacked ? 26 : 31, reason ? C.red : C.ink, 8, true, 0, 0));

    courtyard(ui, box, counts);
    const hint = box.addChild(new Laya.Sprite()).pos(UI.inset, 505).size(600, 65);
    row(ui, hint, 300, 32, 420, { id: "icon_heart", size: 30, gap: 0, name: "PopulationHeart" }, text(populationHint(s), 25, C.muted, 12, false));
    for (const [edge, inner] of [[16, 80], [584, 520]]) {
        hint.graphics.drawLine(edge, 32, inner, 32, "#dcbb7c", 2);
        hint.graphics.drawCircle(inner, 32, 3.8, "#d9aa63");
    }

    const bill = box.addChild(new Laya.Sprite()).pos(UI.inset, 577).size(600, 147);
    ctx.art.panel(bill, "panel_card_fern", 600, 147);
    ui.image(bill, "resident_panel_leaves", 0, 0, 300, 147, false);
    ui.image(bill, "resident_panel_leaves", 600, 0, 300, 147, false).scale(-1, 1);
    row(ui, bill, 300, 42, 460, text("每夜净得", 31, C.ink, 0, true, 0, 0), coin(46, 17), text(`+${counts.net}`, 41, C.green, 7, true, 0, 2));
    row(ui, bill, 164, 101, 246, text("劳作产出", 26, C.muted, 0, false, 0, 0), coin(34, 12), text(`+${counts.production}`, 29, C.green, 6));
    bill.graphics.drawCircle(300, 101, 3.6, "#a2b674");
    row(ui, bill, 436, 101, 246, text("每夜消耗", 26, C.muted, 0, false), coin(34, 12), text(`−${counts.expense}`, 29, C.red, 6));

    const foot = box.addChild(new Laya.Sprite()).pos(UI.inset, 738).size(600, 119);
    foot.name = "LaborFooter";
    const amount = s.population.pending, available = amount > 0, ready = canAct && available;
    const wide = amount >= 1000;
    if (!wide) ui.image(foot, available || !s.completed ? "resident_panel_pile" : "resident_panel_paid", 0, 0, 126, 115, false).alpha = !s.completed ? .5 : 1;
    const cx = wide ? 146 : 205;
    row(ui, foot, cx, 26, 158, text("累计待领", 27, C.muted, 0, false));
    row(ui, foot, cx, 77, wide ? 288 : 156, coin(50, 0, "LaborCoin"), text(amount, 47, available ? C.timber : C.muted, 10, true, 0, 2));
    const face = ui.button(foot, available ? "一键领取" : s.completed ? "已领取" : "待劳作", 306, 9, 294,
        () => {
            if (ctx.current !== p || ctx.game.state !== s || ctx.game.saves.pending) return;
            ctx.prepareCoinClaim?.(foot.getChildByName("LaborCoin") as Laya.Sprite, "labor");
            ctx.game.claimLabor();
        }, C.gold, 98, ready).getChildByName("buttonFace") as Laya.Sprite;
    if (ready) highlights.set(p, new LaborGlow(ui, face));
    else highlights.delete(p);
    const cta = face.getChildByName("buttonText") as Laya.Text;
    cta.fontSize = 35;
    center(ui, cta, 147, 45, 0, 2);
    if (ready) face.setChildIndex(cta, face.numChildren - 1);
}

export function updatePeople(ctx: PanelContext, p: Panel, dt: number) {
    if (ctx.current === p && !actionHintsBlocked(ctx.game)) highlights.get(p)?.advance(dt);
}
