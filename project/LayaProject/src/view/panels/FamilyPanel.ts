import { birthUnavailableReason, capacity, person } from "../../game/VillageQueries";
import type { GameState } from "../../game/GameState";
import { RULE } from "../../game/GameConfig";
import { C, UI } from "../UiTheme";
import { actionHintsBlocked, familyActionHints } from "../ActionHints";
import { ScrollList } from "../ScrollList";
import { coloredName } from "../ViewText";
import { cardArt } from "./PanelCards";
import type { Panel, PanelContext } from "./PanelContext";
import { residentCardText } from "./ResidentCards";

/** 顶部固定保留两个家庭操作。页面随卡片数量收高，短屏为列表保留空间。 */
const FAMILY_UI = {
    panelHeight: 930, safeInset: 48, bottom: 42, compactSafeHeight: 840,
    top: 121, compactTop: 108, actionHeight: 144, compactActionHeight: 119,
    headingGap: 15, headingHeight: 48, listGap: 18, rowHeight: 170, gap: 14, emptyHeight: 218,
    iconX: 20, iconSize: 74, labelGap: 12, buttonWidth: 194, buttonHeight: 64, rightInset: 24,
    portrait: 86, childPortrait: 58, dividerX: 307, childMargin: 21, childFill: "#eceecf",
    emptyFill: "#f4e9d0", progressFill: "#799b55", progressTrack: "#d4ddae"
} as const;

export function drawFamilyPanel(ctx: PanelContext, s: GameState, p: Panel, safeHeight: number) {
    const blocked = actionHintsBlocked(ctx.game);
    const { pair, birthFamily } = familyActionHints(s, blocked);
    const freeBeds = capacity(s) - s.people.length;
    const { headingHeight, rowHeight, gap, iconX, iconSize, labelGap, buttonWidth, buttonHeight, rightInset,
        portrait, childPortrait, dividerX, childMargin } = FAMILY_UI;
    const width = UI.contentWidth, compact = safeHeight < FAMILY_UI.compactSafeHeight;
    const top = compact ? FAMILY_UI.compactTop : FAMILY_UI.top;
    const actionHeight = compact ? FAMILY_UI.compactActionHeight : FAMILY_UI.actionHeight;
    const headingY = top + 2 * actionHeight + FAMILY_UI.headingGap;
    const rowsTop = headingY + headingHeight + FAMILY_UI.listGap;
    const step = rowHeight + gap;
    const contentHeight = s.families.length ? s.families.length * step - gap : FAMILY_UI.emptyHeight;
    const height = Math.min(FAMILY_UI.panelHeight, safeHeight - FAMILY_UI.safeInset, rowsTop + contentHeight + FAMILY_UI.bottom);
    const help = `村里按名单顺序安排符合条件的一对村民或一个家庭。成家免费。迎接孩子需要空床和费用，同一家须间隔 ${RULE.birthCooldown} 次守村胜利。`;
    const box = ctx.modal("家庭与养育", "", true, { width: UI.panelWidth, height }, help);
    const buttonX = width - rightInset - buttonWidth, textX = iconX + iconSize + labelGap;
    const textWidth = buttonX - textX - labelGap;
    const canSubmit = () => ctx.current === p && ctx.game.state === s && !actionHintsBlocked(ctx.game);
    const unavailable = s.phase !== "DAY" ? "备战时可安排" : blocked ? "稍后可以安排" : undefined;

    const actions = box.addChild(new Laya.Sprite()).pos(UI.inset, top).size(width, 2 * actionHeight);
    ctx.art.panel(actions, "panel_card", width, actions.height);
    actions.graphics.drawRect(rightInset, actionHeight, width - 2 * rightInset, 1, C.trim);

    const actionRow = (name: string, y: number, icon: string, title: string, detail: string,
        button: string, enabled: boolean, submit: () => void) => {
        const row = box.addChild(new Laya.Sprite()).pos(UI.inset, y).size(width, actionHeight);
        row.name = name;
        const iconNode = ctx.ui.image(row, icon, iconX, (actionHeight - iconSize) / 2, iconSize);
        iconNode.name = name + "Icon";
        const lift = compact ? 12 : 0;
        residentCardText(ctx, row, title, textX, 22 - lift, textWidth, 44, 31, C.ink, true);
        residentCardText(ctx, row, detail, textX, 71 - lift, textWidth, 46, 26, enabled ? C.ink : C.muted);
        ctx.ui.button(row, button, buttonX, 27 - lift, buttonWidth, submit, C.gold, buttonHeight, enabled);
        return row;
    };

    const marriage = actionRow("FamilyMarriageAction", top, "icon_heart", "成家",
        pair?.map(q => coloredName(q)).join(" 和 ") ?? unavailable ?? "暂无合适的村民", "安排成家", !!pair, () => {
            if (pair && canSubmit()) ctx.send({ type: "FAMILY", a: pair[0].id, b: pair[1].id });
        });
    const costY = actionHeight - 39;
    if (pair) residentCardText(ctx, marriage, "免费", buttonX, costY, buttonWidth, 30, 24, C.muted).align = "center";

    const household = birthFamily?.partners.map(id => coloredName(person(s, id))).join(" 和 ");
    const reason = unavailable ?? (!s.families.length ? "先安排村民成家"
        : !Number.isSafeInteger(s.nextPerson + 1) ? "人口编号已达安全范围"
            : birthUnavailableReason(s, s.families[0].id) ?? "暂无可迎接的家庭");
    // 床位总数在下方已显示，操作行保留原因和玩家可做的事。
    const detail = household ?? reason.replace(/^住房已满 \d+\/\d+ 人，/, "住房已满，");
    const nurture = actionRow("FamilyBirthAction", top + actionHeight, "icon_baby", "养育", detail,
        "迎接孩子", !!birthFamily, () => {
            if (birthFamily && canSubmit()) ctx.send({ type: "BIRTH", family: birthFamily.id });
        });
    if (birthFamily) ctx.ui.iconValue(nurture, "icon_coin", `${RULE.birthCost} 尔币`, buttonX, costY, buttonWidth, 30, C.timber, 24);

    const heading = box.addChild(new Laya.Sprite()).pos(UI.inset, headingY).size(width, headingHeight);
    residentCardText(ctx, heading, "村里家庭", 4, 0, 142, headingHeight, 31, C.ink, true);
    residentCardText(ctx, heading, `${s.families.length} 户`, 153, 0, 126, headingHeight, 24, C.muted);
    ctx.ui.iconValue(heading, "icon_family", `空床 ${freeBeds}`, width - 170, 0, 152, headingHeight, C.muted, 24, "right");
    heading.graphics.drawRect(4, headingHeight, width - 8, 1, C.trim);

    const viewport = height - rowsTop - FAMILY_UI.bottom;
    if (viewport <= 0) return;
    if (!s.families.length) {
        const empty = box.addChild(new Laya.Sprite()).pos(UI.inset, rowsTop).size(width, viewport);
        empty.name = "emptyState";
        ctx.art.panel(empty, "panel_card", width, viewport);
        if (viewport >= 160) {
            const size = Math.min(76, viewport - 110);
            ctx.ui.image(empty, "icon_family", (width - size) / 2, (viewport - size - 82) / 2, size);
            residentCardText(ctx, empty, "村里还没有家庭", 24, viewport / 2 + 7, width - 48, 42, 29, C.ink, true).align = "center";
            residentCardText(ctx, empty, "安排成家后，就能在这里查看。", 24, viewport / 2 + 49, width - 48, 35, 24, C.muted).align = "center";
        } else {
            residentCardText(ctx, empty, "村里还没有家庭", 18, 0, width - 36, viewport, 26, C.muted).align = "center";
        }
        return;
    }

    // ScrollList 始终预留滚动栏；短列表把空栏放进面板留白，使卡片右侧与操作区对齐。
    const listWidth = contentHeight > viewport ? width : width + UI.scrollGutter;
    const cardWidth = listWidth - UI.scrollGutter;
    const rows = new ScrollList(listWidth, viewport, contentHeight, p.scroll, value => p.scroll = value);
    rows.pos(UI.inset, rowsTop); box.addChild(rows);
    rows.setVirtualRows(s.families.length, step, (i, row) => {
        const family = s.families[i];
        const card = row.addChild(new Laya.Sprite()).size(cardWidth, rowHeight);
        card.name = `family:${family.id}`;
        ctx.art.panel(card, "panel_card", cardWidth, rowHeight);
        const partners = family.partners.map(id => person(s, id));
        partners.forEach((partner, index) => {
            const x = index === 0 ? 40 : 181;
            cardArt(ctx, card, ctx.art.portraitId(partner), x, 18, portrait);
            residentCardText(ctx, card, coloredName(partner), x - 18, 111, portrait + 36, 36, 26, C.ink, true).align = "center";
        });
        ctx.ui.image(card, "icon_heart", 139, 49, 30);
        card.graphics.drawRect(dividerX, 24, 1, 122, C.trim);
        const childX = dividerX + childMargin, childWidth = cardWidth - childX - rightInset;
        const child = s.people.find(q => !q.adult && family.partners.every(id => q.parents.includes(id)));
        // 底色和进度属于家庭卡的前景，放在九宫格底板子节点之后。
        const status = card.addChild(new Laya.Sprite()).pos(childX, 23).size(childWidth, 122);
        status.graphics.drawRoundRect(0, 0, childWidth, status.height, 17, 17, 17, 17,
            child ? FAMILY_UI.childFill : FAMILY_UI.emptyFill);
        if (!child) {
            residentCardText(ctx, status, "暂无幼儿", 12, 0, childWidth - 24, status.height, 24, C.muted).align = "center";
            return;
        }
        ctx.ui.image(status, ctx.art.portraitId(child), 16, 30, childPortrait);
        const nameX = 91, nameWidth = childWidth - nameX - 15;
        residentCardText(ctx, status, coloredName(child), nameX, 10, nameWidth, 34, 27, C.ink, true);
        residentCardText(ctx, status, `再守 ${RULE.growNights - child.growth} 波长大`, nameX, 47, nameWidth, 31, 24, C.green);
        const segmentGap = 6, segment = (nameWidth - (RULE.growNights - 1) * segmentGap) / RULE.growNights;
        for (let n = 0; n < RULE.growNights; n++)
            status.graphics.drawRoundRect(nameX + n * (segment + segmentGap), 87, segment, 9, 4, 4, 4, 4,
                n < child.growth ? FAMILY_UI.progressFill : FAMILY_UI.progressTrack);
    });
}
