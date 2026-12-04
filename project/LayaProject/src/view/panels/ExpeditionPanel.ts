import { EXPEDITION, EXPEDITION_EVENTS, EXPEDITION_ROUTES, ExpeditionRoute } from "../../config/ExpeditionConfig";
import { Expedition, ExpeditionReport, expeditionClaimQuote, expeditionDeparturePreview, expeditionNightsLeft, expeditionUnavailableReason } from "../../game/Expedition";
import { ITEMS } from "../../config/ShopConfig";
import { GameState, isWorkingAdult } from "../../game/GameState";
import { JOB_NAMES } from "../../game/VillageRules";
import { actionHintsBlocked } from "../ActionHints";
import { ScrollList } from "../ScrollList";
import { C, UI } from "../UiTheme";
import { coloredName } from "../ViewText";
import type { Panel, PanelContext } from "./PanelContext";
import { residentCardText } from "./ResidentCards";

const ROUTES = Object.keys(EXPEDITION_ROUTES) as ExpeditionRoute[];
const HELP = "每守住一夜，就收到一份探索战报。探索途中可能赚到尔币，回村后可领取随机收获。探索期间暂停村务和寿命。";
/** 以 720 宽逻辑画布计。路线和派遣操作固定，中间名单独立滚动。 */
const STYLE = {
    inset: 42, top: 113, bottom: 30, gap: 14,
    route: 132, candidate: 102, footer: 119, maxDispatch: 898,
    identity: 112, progress: 116, report: 120, reward: 136,
    action: 72, pad: 22,
} as const;
const CONTENT_WIDTH = UI.panelWidth - 2 * STYLE.inset;

function card(ctx: PanelContext, host: Laya.Sprite, name: string, x: number, y: number, width: number, height: number,
    skin: "panel_card" | "panel_card_fern" | "panel_card_blue" = "panel_card") {
    const box = new Laya.Sprite();
    box.pos(x, y).size(width, height);
    box.name = name;
    ctx.art.panel(box, skin, width, height);
    host.addChild(box);
    return box;
}

function reportCard(ctx: PanelContext, host: Laya.Sprite, report: ExpeditionReport, x: number, y: number, night: number) {
    const event = EXPEDITION_EVENTS[report.event];
    const box = card(ctx, host, "ExpeditionReport", x, y, CONTENT_WIDTH, STYLE.report);
    residentCardText(ctx, box, event.area, STYLE.pad, 14, report.coins === undefined ? CONTENT_WIDTH - 172 : CONTENT_WIDTH - 342, 37, 31, C.ink, true);
    if (report.coins !== undefined)
        ctx.ui.iconValue(box, "icon_coin", `+${report.coins} 尔币`, CONTENT_WIDTH - 289, 15, 153, 30, C.green, 23, "left");
    residentCardText(ctx, box, `第 ${night} 夜`, CONTENT_WIDTH - 134, 14, 112, 37, 24, C.green, true).align = "right";
    const body = ctx.ui.label(box, event.text, STYLE.pad, 53, CONTENT_WIDTH - 2 * STYLE.pad, 25, C.ink, false, 48);
    body.overflow = Laya.Text.SHRINK;
}

function explorer(ctx: PanelContext, host: Laya.Sprite, s: GameState, trip: Expedition, status?: string) {
    const box = card(ctx, host, "ExpeditionIdentity", STYLE.inset, STYLE.top, CONTENT_WIDTH, STYLE.identity, "panel_card_fern");
    const member = s.people.find(p => p.id === trip.personId);
    ctx.ui.image(box, member ? ctx.art.portraitId(member) : "icon_backpack", 20, 12, 88);
    residentCardText(ctx, box, trip.name, 127, 15, CONTENT_WIDTH - 155, 43, 35, C.ink, true);
    const route = EXPEDITION_ROUTES[trip.route].name;
    residentCardText(ctx, box, status ? `${route} · ${status}` : route, 127, 62, CONTENT_WIDTH - 155, 32, 26, C.muted);
}

function progressCard(ctx: PanelContext, host: Laya.Sprite, trip: Expedition) {
    const y = STYLE.top + STYLE.identity + STYLE.gap;
    const box = card(ctx, host, "ExpeditionProgress", STYLE.inset, y, CONTENT_WIDTH, STYLE.progress);
    const total = EXPEDITION_ROUTES[trip.route].nights, count = trip.reports.length;
    residentCardText(ctx, box, `探索进度 ${count} / ${total} 夜`, STYLE.pad, 13, 282, 34, 29, C.ink, true);
    residentCardText(ctx, box, count < total ? `再守住 ${total - count} 夜回村` : "已回村",
        306, 13, CONTENT_WIDTH - 328, 34, 24, C.green, true).align = "right";
    const start = 39, span = CONTENT_WIDTH - 2 * start, lineY = 78;
    box.graphics.drawLine(start, lineY, start + span, lineY, C.trim, 4);
    for (let i = 0; i < total; i++) {
        const at = start + i * span / (total - 1), done = i < count;
        box.graphics.drawCircle(at, lineY, 14, done ? C.selection : C.cream, done ? C.green : C.trim, 2);
        if (done) box.graphics.drawLines(0, 0, [at - 6, lineY, at - 2, lineY + 4, at + 6, lineY - 5], C.cream, 3);
    }
}

export function drawExpeditionReportPopup(ctx: PanelContext, s: GameState, trip: Expedition) {
    const count = trip.reports.length, left = expeditionNightsLeft(trip);
    const top = STYLE.top + STYLE.identity + STYLE.gap;
    const buttonY = top + STYLE.report + 65;
    const box = ctx.modal("521探索战报", "", false, { width: UI.panelWidth, height: buttonY + STYLE.action + STYLE.bottom });
    explorer(ctx, box, s, trip);
    reportCard(ctx, box, trip.reports[count - 1], STYLE.inset, top, count);
    const statusY = top + STYLE.report + 12;
    if (!left && trip.rewardConverted) ctx.ui.iconValue(box, "icon_coin", "旧奖励已折入余额", STYLE.inset, statusY, CONTENT_WIDTH, 39, C.muted, 26);
    else residentCardText(ctx, box, left ? `再守住 ${left} 夜回村` : "已回村 · 可领取本趟收获",
        STYLE.inset, statusY, CONTENT_WIDTH, 39, 26, C.muted).align = "center";
    ctx.ui.centerButton(box, left || trip.rewardConverted ? "继续" : "查看收获", buttonY, () => ctx.send({
        type: "ACK_EXPEDITION_REPORT", run: s.run, departedAfter: trip.departedAfter, reportCount: count
    }), C.gold, !actionHintsBlocked(ctx.game), CONTENT_WIDTH, STYLE.action);
}

export function drawExpeditionReturn(ctx: PanelContext, s: GameState, automatic: boolean) {
    const trip = s.expedition!, reward = expeditionClaimQuote(s);
    if (!reward) return;
    const top = STYLE.top + STYLE.identity + STYLE.gap;
    const buttonY = top + STYLE.reward + STYLE.gap;
    const box = ctx.modal(automatic ? "探索归来" : "探索行囊", "", !automatic,
        { width: UI.panelWidth, height: buttonY + STYLE.action + STYLE.bottom });
    explorer(ctx, box, s, trip, `${trip.reports.length} 夜 · 已回村`);
    const item = typeof reward === "string" ? ITEMS[reward] : null;
    const prize = card(ctx, box, "ExpeditionReward", STYLE.inset, top, CONTENT_WIDTH, STYLE.reward);
    const icon = ctx.ui.image(prize, item?.icon ?? "icon_coin", 27, 18, 100);
    const title = typeof reward === "string" ? `${ITEMS[reward].name} ×1` : `尔币 +${reward.coins}`;
    residentCardText(ctx, prize, title, 150, 19, CONTENT_WIDTH - 174, 49, 35, C.ink, true);
    residentCardText(ctx, prize, item ? "领取后放入背包" : "领取后加入尔币余额", 150, 76, CONTENT_WIDTH - 174, 38, 26, C.muted);
    const blocked = actionHintsBlocked(ctx.game), alternateWidth = 212, primaryX = STYLE.inset + alternateWidth + STYLE.gap;
    if (automatic) ctx.ui.button(box, "稍后领取", STYLE.inset, buttonY, alternateWidth,
        () => ctx.send({ type: "DISMISS_EXPEDITION" }), C.muted, STYLE.action, !blocked);
    ctx.ui.button(box, "收下", automatic ? primaryX : STYLE.inset, buttonY,
        automatic ? CONTENT_WIDTH - alternateWidth - STYLE.gap : CONTENT_WIDTH,
        () => ctx.claimExpedition(icon), C.gold, STYLE.action, !blocked);
}

function drawExpeditionProgress(ctx: PanelContext, s: GameState, panel: Panel, available: number, trip: Expedition) {
    const count = trip.reports.length, listY = STYLE.top + STYLE.identity + STYLE.gap + STYLE.progress + 56;
    const step = STYLE.report + STYLE.gap, contentHeight = count ? count * step - STYLE.gap : 62;
    const height = Math.min(available - STYLE.bottom, listY + contentHeight + STYLE.bottom);
    const box = ctx.modal(EXPEDITION.name, "", true, { width: UI.panelWidth, height }, HELP);
    explorer(ctx, box, s, trip, "探索中 · 寿命暂停");
    progressCard(ctx, box, trip);
    residentCardText(ctx, box, "探索战报", STYLE.inset, listY - 43, CONTENT_WIDTH, 36, 29, C.ink, true);
    if (!count) {
        const empty = card(ctx, box, "ExpeditionEmptyReports", STYLE.inset, listY, CONTENT_WIDTH, contentHeight);
        residentCardText(ctx, empty, "守住下一夜后可查看战报", STYLE.pad, 11, CONTENT_WIDTH - 2 * STYLE.pad, 40, 26, C.muted);
        return;
    }
    const list = new ScrollList(CONTENT_WIDTH + UI.scrollGutter, height - listY - STYLE.bottom, contentHeight,
        panel.scroll, offset => panel.scroll = offset);
    list.pos(STYLE.inset, listY);
    box.addChild(list);
    trip.reports.forEach((report, i) => reportCard(ctx, list.content, report, 0, i * step, i + 1));
}

function drawDispatch(ctx: PanelContext, s: GameState, panel: Panel, available: number) {
    const height = Math.min(STYLE.maxDispatch, available - STYLE.bottom);
    const box = ctx.modal(EXPEDITION.name, "", true, { width: UI.panelWidth, height }, HELP);
    const route = panel.expeditionRoute ?? ROUTES[0], blocked = actionHintsBlocked(ctx.game);
    const candidates = s.people.filter(isWorkingAdult).map(p => ({ p, reason: expeditionUnavailableReason(s, p.id) })).sort((a, b) =>
        Number(!!a.reason) - Number(!!b.reason) || Number(a.p.job !== "WAITING") - Number(b.p.job !== "WAITING"));
    const selected = candidates.find(member => member.p.id === panel.preview && !member.reason)?.p;
    const routeWidth = (CONTENT_WIDTH - STYLE.gap) / ROUTES.length;
    ROUTES.forEach((value, index) => {
        const option = EXPEDITION_ROUTES[value], isSelected = value === route;
        const tile = ctx.ui.button(box, "", STYLE.inset + index * (routeWidth + STYLE.gap), STYLE.top,
            routeWidth, () => {
                if (value === route || ctx.current !== panel) return;
                panel.expeditionRoute = value;
                ctx.refresh();
            }, C.muted, STYLE.route, true, isSelected ? "panel_card_fern" : "panel_card_blue");
        tile.name = `ExpeditionRoute:${value}`;
        ctx.ui.choiceState(tile, isSelected);
        const face = tile.getChildByName("buttonFace") as Laya.Sprite;
        const titleWidth = routeWidth - 2 * STYLE.pad - (isSelected ? 32 : 0);
        residentCardText(ctx, face, option.name, STYLE.pad, 12, titleWidth, 35, 30, C.ink, true);
        if (isSelected) residentCardText(ctx, face, "✓", routeWidth - 51, 12, 29, 35, 25, C.green, true);
        residentCardText(ctx, face, `${option.nights} 夜回村`, STYLE.pad, 50, routeWidth - 2 * STYLE.pad, 29, 24, C.muted);
        ctx.ui.iconValue(face, "icon_backpack", "随机道具或尔币", STYLE.pad, 87,
            routeWidth - 2 * STYLE.pad, 31, C.ink, 24, "left");
    });
    const listY = STYLE.top + STYLE.route + 54, footerY = height - STYLE.bottom - STYLE.footer;
    residentCardText(ctx, box, "派谁出发", STYLE.inset, listY - 42, CONTENT_WIDTH, 36, 29, C.ink, true);
    const step = STYLE.candidate + 10, count = Math.max(1, candidates.length);
    const list = new ScrollList(CONTENT_WIDTH + UI.scrollGutter, footerY - STYLE.gap - listY, count * step - 10,
        panel.scroll, offset => panel.scroll = offset);
    list.pos(STYLE.inset, listY);
    box.addChild(list);
    list.setVirtualRows(count, step, (index, row) => {
        const member = candidates[index];
        if (!member) {
            const empty = card(ctx, row, "ExpeditionEmptyCandidates", 0, 0, CONTENT_WIDTH, STYLE.candidate);
            residentCardText(ctx, empty, "暂无可派的成年村民", STYLE.pad, 30, CONTENT_WIDTH - 2 * STYLE.pad, 42, 27, C.muted);
            return;
        }
        const { p, reason } = member, isSelected = selected === p;
        const tile = ctx.ui.button(row, "", 0, 0, CONTENT_WIDTH, () => {
            if (ctx.current !== panel || actionHintsBlocked(ctx.game) || p.id === panel.preview) return;
            panel.preview = p.id;
            ctx.refresh();
        }, C.muted, STYLE.candidate, !reason && !blocked, isSelected ? "panel_card_fern" : true);
        tile.name = `ExpeditionPerson:${p.id}`;
        ctx.ui.choiceState(tile, isSelected);
        const face = tile.getChildByName("buttonFace") as Laya.Sprite, textX = 110;
        ctx.ui.image(face, ctx.art.portraitId(p), 18, 11, 80);
        residentCardText(ctx, face, coloredName(p), textX, 13, CONTENT_WIDTH - textX - 85, 37, 29, C.ink, true);
        residentCardText(ctx, face, reason ?? JOB_NAMES[p.job], textX, 53, CONTENT_WIDTH - textX - 85, 32, 23, C.muted);
        if (isSelected) residentCardText(ctx, face, "✓ 已选", CONTENT_WIDTH - 114, 33, 92, 36, 24, C.green, true).align = "right";
    });
    const footer = card(ctx, box, "ExpeditionDispatchFooter", STYLE.inset, footerY, CONTENT_WIDTH, STYLE.footer, "panel_card_fern");
    const buttonWidth = 198, textWidth = CONTENT_WIDTH - 3 * STYLE.pad - buttonWidth;
    residentCardText(ctx, footer, selected ? coloredName(selected) : "选择一位村民", STYLE.pad, 13, textWidth, 38, 29, C.ink, true);
    if (selected) {
        const preview = expeditionDeparturePreview(s, selected.id, route);
        const assignment = preview.replacements.length ? `${preview.replacements.map(p => p.name).join("、")}补岗` : JOB_NAMES[selected.job];
        residentCardText(ctx, footer, assignment, STYLE.pad, 53, textWidth, 27, 23, C.muted);
        if (preview.coins) {
            const signed = preview.coins > 0 ? `+${preview.coins}` : String(preview.coins);
            ctx.ui.iconValue(footer, "icon_coin", `工厂追加 ${signed}`, STYLE.pad, 81, textWidth, 25, C.muted, 23, "left");
        }
    }
    ctx.ui.button(footer, "派出探索", CONTENT_WIDTH - STYLE.pad - buttonWidth, 27, buttonWidth, () => {
        if (!selected || ctx.current !== panel || actionHintsBlocked(ctx.game)) return;
        const destination = EXPEDITION_ROUTES[route];
        ctx.confirmSpend({ title: "确认派出", actionText: "确认派出", image: ctx.art.portraitId(selected),
            detail: `${selected.name}将前往「${destination.name}」${destination.nights} 夜\n探索期间暂停村务和寿命` },
            () => ctx.send({ type: "START_EXPEDITION", id: selected.id, route }));
    }, C.gold, 64, !!selected && !blocked);
}

export function drawExpeditionPanel(ctx: PanelContext, s: GameState, panel: Panel, available: number) {
    const trip = s.expedition;
    if (trip?.rewardConverted) drawExpeditionReportPopup(ctx, s, trip);
    else if (trip?.remaining) drawExpeditionReturn(ctx, s, false);
    else if (trip) drawExpeditionProgress(ctx, s, panel, available, trip);
    else drawDispatch(ctx, s, panel, available);
}
