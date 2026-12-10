import { PATROL } from "../../config/PatrolConfig";
import { VILLAGER_QUALITY } from "../../config/VillagerQuality";
import { RULE } from "../../game/GameConfig";
import { GameState, isElder, isWorkingAdult } from "../../game/GameState";
import { actionHintsBlocked, jobVacancyHints } from "../ActionHints";
import { JOB_NAMES, person } from "../../game/VillageRules";
import { ScrollList } from "../ScrollList";
import { C, UI } from "../UiTheme";
import { cardArt, detailTabs, DETAIL_TABS } from "./PanelCards";
import { Panel, PanelContext } from "./PanelContext";
import { drawResidentTalent, drawResidentQuality, residentCardText } from "./ResidentCards";

/** 审稿版的卡片尺度，单位为逻辑像素。留白同时给短屏的面板回弹预留空间。 */
const DETAIL = { top: 118, bottom: 49, screenMargin: 24, gap: 19, profile: 246, talent: 170, bonus: 156,
    work: 177, closedWork: 161, status: 138 } as const;

export function drawPersonDetailPanel(ctx: PanelContext, s: GameState, p: Panel, safeHeight: number) {
    const q = person(s, p.id!);
    const quality = VILLAGER_QUALITY[q.quality], special = q.quality !== "COMMON";
    const elder = isElder(q), worker = isWorkingAdult(q);
    const canAssign = isWorkingAdult(q) && (s.phase === "DAY" || s.phase === "NIGHT" && !!ctx.game.battle);
    const statusHeight = worker ? canAssign ? DETAIL.work : DETAIL.closedWork : DETAIL.status;
    const talentHeight = DETAIL.talent + (q.traits.length - 2) * 44;
    const section = p.tab ?? 0, tabs = ["基本资料", "能力", elder ? "养老" : q.adult ? "岗位" : "成长"];
    const abilityHeight = talentHeight + (special ? DETAIL.bonus + DETAIL.gap : 0);
    const contentHeight = [DETAIL.profile, abilityHeight, statusHeight][section];
    const bodyTop = DETAIL.top + DETAIL_TABS.height + DETAIL.gap;
    const preferredHeight = bodyTop + Math.max(DETAIL.profile, abilityHeight, statusHeight) + DETAIL.bottom;
    const height = Math.min(preferredHeight, Math.floor(safeHeight) - DETAIL.screenMargin * 2);
    const help = elder ? "养老的村民仍占一个住房名额。每守住一波，养老时间减少一天，寿终后腾出住房。"
        : !q.adult ? "婴儿每守住一波，成长一天。" : "工厂工作与驻塔互不占用。";
    const box = ctx.modal("村民详情", "", true, { width: UI.panelWidth, height }, help);
    if (p.back) ctx.ui.backButton(box, () => ctx.open(p.back!, true));
    detailTabs(ctx, box, tabs, section, UI.inset, DETAIL.top, UI.contentWidth, index => {
        p.tab = index; p.scroll = 0; ctx.refresh();
    });
    let parent = box, x: number = UI.inset, y: number = bodyTop;
    if (contentHeight > height - bodyTop - DETAIL.bottom) {
        const list = new ScrollList(UI.contentWidth + UI.scrollGutter, height - bodyTop - DETAIL.bottom,
            contentHeight, p.scroll, offset => p.scroll = offset);
        list.pos(UI.inset, bodyTop); box.addChild(list);
        parent = list.content; x = 0; y = 0;
    }
    const card = (name: string, height: number) => {
        const node = new Laya.Sprite(); node.name = `ResidentDetail:${name}`;
        node.pos(x, y).size(UI.contentWidth, height); ctx.art.panel(node, "panel_card", node.width, node.height);
        parent.addChild(node); y += height + DETAIL.gap;
        return node;
    };
    const text = residentCardText.bind(null, ctx);
    const heading = (node: Laya.Sprite, value: string) => text(node, value, 26, 14, 212, 43, 33, C.ink, true);
    if (section === 0) {
        const bio = card("profile", DETAIL.profile);
        cardArt(ctx, bio, ctx.art.portraitId(q), 20, 13, 220);
        if (special) text(bio, quality.label, 272, 35, 111, 40, 27, q.quality === "HERO" ? C.heroName : C.timber, true);
        text(bio, q.name, 272, special ? 80 : 55, 302, 63, 48, C.ink, true);
        const parents = q.parents.map(id => s.people.find(a => a.id === id)?.name ?? "更早的家族成员");
        const origin = q.origin === "TRAVELER" ? "路过村落的旅人" : "开村人";
        text(bio, `第 ${q.generation} 代${parents.length ? "" : ` · ${origin}`}`, 272, special ? 153 : 130, 302, 38, 25, C.muted);
        if (parents.length) text(bio, `双亲 ${parents.join("、")}`, 272, 198, 302, 30, 24, C.muted);
        return;
    }
    if (section === 1) {
        drawResidentTalent(ctx, card("talent", talentHeight), q);
        if (special) drawResidentQuality(ctx, card("bonus", DETAIL.bonus), quality);
        return;
    }

    const status = card(worker ? "jobs" : "status", statusHeight);
    if (!worker) {
        heading(status, elder ? "养老" : "成长");
        text(status, elder ? `养老还剩 ${q.elderNights} 天` : `距成年还需守住 ${RULE.growNights - q.growth} 波`, 28, 63, 516, 31, 27, C.ink, true);
        if (!elder) text(status, "每守住一波自动成长", 28, 98, 510, 30, 25, C.muted);
        return;
    }

    heading(status, "岗位");
    status.graphics.drawRoundRect(395, 17, 180, 40, 14, 14, 14, 14, C.fernArt);
    text(status, `距退休 ${q.nights} 天`, 405, 22, 160, 30, 24, C.green, true).align = "center";
    const staffing = ctx.game.battle?.base ?? s, stationed = staffing.towers.findIndex(t => t.operator === q.id);
    const duty = q.id === staffing.patrol.captain ? PATROL.role : stationed < 0 ? "空闲" : `第 ${stationed + 1} 塔`;
    text(status, JOB_NAMES[q.job], 28, 66, 155, 44, 33, C.ink, true);
    text(status, `防守 · ${duty}`, 28, 117, 181, 32, 24, C.muted);
    if (!canAssign) return;
    const blocked = actionHintsBlocked(ctx.game);
    ctx.ui.button(status, "去名册安排 ›", 315, 79, 259,
        () => ctx.open({ type: "people", preview: q.id, rosterFocus: q.id, back: p }), C.green, 72, !blocked);
    if (q.job === "WAITING" && jobVacancyHints(s, blocked).SEWING) ctx.ui.cellActionBadge(status, "JobAssignActionHint");
}
