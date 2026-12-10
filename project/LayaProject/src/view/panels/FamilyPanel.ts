import { birthUnavailableReason, capacity, person } from "../../game/VillageQueries";
import type { GameState } from "../../game/GameState";
import { RULE } from "../../game/GameConfig";
import { C, UI } from "../UiTheme";
import { actionHintsBlocked, familyActionHints } from "../ActionHints";
import { ScrollList } from "../ScrollList";
import { coloredName, reasonBesideCost } from "../ViewText";
import { cardArt } from "./PanelCards";
import type { Panel, PanelContext } from "./PanelContext";
import { residentCardText } from "./ResidentCards";

/** 加高卡片和头像，让家庭成员及成长信息分两行阅读。短屏保留顶部操作，家庭列表独立滚动。 */
const FAMILY_UI = { panelHeight: 1020, top: 115, gap: 18, actionHeight: 142, headingHeight: 48, rowHeight: 154,
    inset: 20, iconSize: 52, buttonWidth: 176, buttonHeight: 64, portrait: 82, childPortrait: 42 } as const;

export function drawFamilyPanel(ctx: PanelContext, s: GameState, p: Panel, safeHeight: number) {
    const blocked = actionHintsBlocked(ctx.game);
    const { pair, birthFamily } = familyActionHints(s, blocked);
    const freeBeds = capacity(s) - s.people.length;
    const height = Math.min(FAMILY_UI.panelHeight, safeHeight - 48);
    const help = `村里按名单顺序安排符合条件的一对村民或一个家庭。成家免费。迎接孩子需要空床和费用，同一家须间隔 ${RULE.birthCooldown} 次守村胜利。`;
    const box = ctx.modal("家庭与养育", "", true, { width: UI.panelWidth, height }, help);
    const { top, gap, actionHeight, headingHeight, inset, iconSize, buttonWidth, buttonHeight, rowHeight } = FAMILY_UI;
    const width = UI.contentWidth, buttonX = width - inset - buttonWidth, textX = inset + iconSize + 14;
    const textWidth = buttonX - textX - 12;
    const canSubmit = () => ctx.current === p && ctx.game.state === s && !actionHintsBlocked(ctx.game);
    const unavailable = s.phase !== "DAY" ? "备战时可安排" : blocked ? "稍后可以安排" : undefined;

    const marriage = box.addChild(new Laya.Sprite()).pos(UI.inset, top).size(width, actionHeight);
    marriage.name = "FamilyMarriageAction";
    ctx.art.panel(marriage, "panel_card", width, actionHeight);
    ctx.ui.image(marriage, "icon_heart", inset, (actionHeight - iconSize) / 2, iconSize);
    const marriageNames = pair?.map(q => coloredName(q)).join(" 与 ");
    residentCardText(ctx, marriage, marriageNames ?? unavailable ?? "暂无合适的村民", textX, pair ? 24 : 49, textWidth, 44, 28, C.ink, true);
    if (pair) residentCardText(ctx, marriage, "成家免费", textX, 78, textWidth, 36, 23, C.muted);
    const marry = ctx.ui.button(marriage, "安排成家", buttonX, (actionHeight - buttonHeight) / 2, buttonWidth, () => {
        if (pair && canSubmit()) ctx.send({ type: "FAMILY", a: pair[0].id, b: pair[1].id });
    }, C.gold, buttonHeight, !!pair);
    if (pair) ctx.ui.actionBadge(marry, "MarriageActionHint");

    const nurture = box.addChild(new Laya.Sprite()).pos(UI.inset, top + actionHeight + gap).size(width, actionHeight);
    nurture.name = "FamilyBirthAction";
    ctx.art.panel(nurture, "panel_card", width, actionHeight);
    ctx.ui.image(nurture, "icon_baby", inset, (actionHeight - iconSize) / 2, iconSize);
    const household = birthFamily?.partners.map(id => coloredName(person(s, id))).join(" 与 ");
    const reason = unavailable ?? (!s.families.length ? "先安排村民成家"
        : !Number.isSafeInteger(s.nextPerson + 1) ? "人口编号已达安全范围"
            : birthUnavailableReason(s, s.families[0].id) ?? "暂无可迎接的家庭");
    const status = household ?? reasonBesideCost(reason);
    if (status) residentCardText(ctx, nurture, status, textX, 24, textWidth, 44, 28, C.ink, true);
    else ctx.ui.costReason(nurture, "尔币不足", textX, 25, textWidth, 43, 25);
    ctx.ui.iconValue(nurture, "motion_house_body", `空床 ${freeBeds}`, textX, 78, 134, 36, C.muted, 22, "left");
    ctx.ui.coinCost(nurture, s, { coins: RULE.birthCost }, textX + 141, 78, textWidth - 141, 36);
    const birth = ctx.ui.button(nurture, "迎接孩子", buttonX, (actionHeight - buttonHeight) / 2, buttonWidth, () => {
        if (birthFamily && canSubmit()) ctx.send({ type: "BIRTH", family: birthFamily.id });
    }, C.gold, buttonHeight, !!birthFamily);
    if (birthFamily) ctx.ui.actionBadge(birth, "BirthActionHint");

    const headingY = nurture.y + actionHeight + gap;
    residentCardText(ctx, box, "已有家庭", UI.inset + 3, headingY, width - 6, headingHeight, 28, C.ink, true);
    const rowsTop = headingY + headingHeight + 8, viewport = height - rowsTop - UI.inset;
    if (viewport <= 0) return;
    if (!s.families.length) {
        const empty = residentCardText(ctx, box, "暂无已成家的村民", UI.inset, rowsTop + 16, width, 54, 27, C.muted);
        empty.align = "center";
        empty.name = "emptyState";
        return;
    }
    const step = rowHeight + gap, cardWidth = width - UI.scrollGutter;
    const rows = new ScrollList(width, viewport, s.families.length * step - gap, p.scroll, value => p.scroll = value);
    rows.pos(UI.inset, rowsTop); box.addChild(rows);
    rows.setVirtualRows(s.families.length, step, (i, row) => {
        const family = s.families[i];
        const card = row.addChild(new Laya.Sprite()).size(cardWidth, rowHeight);
        card.name = `family:${family.id}`;
        ctx.art.panel(card, "panel_card", cardWidth, rowHeight);
        const partners = family.partners.map(id => person(s, id));
        const { portrait, childPortrait } = FAMILY_UI, portraitY = (rowHeight - portrait) / 2;
        const heartX = inset + portrait + 7, secondX = heartX + 29;
        cardArt(ctx, card, ctx.art.portraitId(partners[0]), inset, portraitY, portrait);
        ctx.ui.image(card, "icon_heart", heartX, (rowHeight - 22) / 2, 22);
        cardArt(ctx, card, ctx.art.portraitId(partners[1]), secondX, portraitY, portrait);
        const nameX = secondX + portrait + 16, nameWidth = cardWidth - nameX - inset;
        residentCardText(ctx, card, partners.map(q => coloredName(q)).join(" 与 "), nameX, 26, nameWidth, 46, 27, C.ink, true);
        const child = s.people.find(q => !q.adult && family.partners.every(id => q.parents.includes(id)));
        if (child) {
            ctx.ui.image(card, ctx.art.portraitId(child), nameX, 83, childPortrait);
            residentCardText(ctx, card, `${coloredName(child)} · 成长 ${child.growth}/${RULE.growNights} 天`,
                nameX + childPortrait + 9, 83, nameWidth - childPortrait - 9, 43, 23, C.muted);
        } else {
            residentCardText(ctx, card, "暂无婴儿", nameX, 83, nameWidth, 43, 23, C.muted);
        }
    });
}
