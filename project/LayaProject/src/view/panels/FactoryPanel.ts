import { FACTORY_NAME, SEWING } from "../../config/RuleConfig";
import { GameState, isAvailableAdult } from "../../game/GameState";
import { sewingSlots, upgradeCost, upgradeUnavailableReason } from "../../game/Growth";
import { economy } from "../../game/VillageQueries";
import { actionHintsBlocked, jobVacancyHints } from "../ActionHints";
import { FACTORY_FRAME } from "../config/VillageSceneConfig";
import { ScrollList } from "../ScrollList";
import { C, UI } from "../UiTheme";
import { amount, growthPreview } from "../ViewText";
import { cardArt } from "./PanelCards";
import { Panel, PanelContext } from "./PanelContext";
import { residentCardText } from "./ResidentCards";

const FACTORY_VIEW = { top: 117, profile: 177, gap: 14, status: 114, workers: 83, footer: 90, rowGap: 12 } as const;

export function drawFactoryPanel(ctx: PanelContext, state: GameState, page: Panel, available: number) {
    const { level } = state.factory;
    const workers = state.people.filter(p => p.job === "SEWING" && isAvailableAdult(state, p));
    const v = FACTORY_VIEW, slots = sewingSlots(level);
    const cost = upgradeCost("FACTORY", level), reason = upgradeUnavailableReason(state, cost), blocked = actionHintsBlocked(ctx.game);
    const content = v.profile + v.status + v.workers + 2 * v.gap;
    const height = Math.min(available - 40, v.top + content + v.footer);
    const box = ctx.modal(FACTORY_NAME, "", true, { width: UI.panelWidth, height },
        "村民白天进厂打螺丝，闲时出门走走。守夜成功后统一结算工厂追加，白天工作与夜间驻塔可以兼顾。");
    if (page.back) ctx.ui.backButton(box, () => ctx.open(page.back!, true));
    const viewport = height - v.top - v.footer;
    const rows = new ScrollList(UI.contentWidth, viewport, content, page.scroll, offset => page.scroll = offset);
    rows.pos(UI.inset, v.top); box.addChild(rows);
    const width = UI.contentWidth - UI.scrollGutter;
    const card = (y: number, height: number, skin = "panel_card") => {
        const node = new Laya.Sprite().pos(0, y).size(width, height);
        ctx.art.panel(node, skin, width, height);
        rows.content.addChild(node);
        return node;
    };
    const profile = card(0, v.profile);
    cardArt(ctx, profile, FACTORY_FRAME, 15, 11, 154, 154, C.fernArt);
    residentCardText(ctx, profile, `${amount(level)} 级电子厂`, 192, 21, width - 217, 51, 37, C.ink, true);
    residentCardText(ctx, profile, `工厂岗位  ${workers.length}/${slots}`, 192, 84, width - 217, 42, 29, C.muted, true);
    const operation = card(v.profile + v.gap, v.status, "panel_card_fern");
    residentCardText(ctx, operation, "守夜追加", 22, 11, 235, 44, 27, C.ink, true);
    ctx.ui.iconValue(operation, "icon_coin", `+${amount(economy(state).sewing, true)}`,
        292, 11, width - 313, 44, C.green, 30);
    residentCardText(ctx, operation, "守夜成功后结算", 22, 62, width - 44, 38, 25, C.muted);
    const staffing = card(v.profile + v.status + 2 * v.gap, v.workers);
    const first = workers[0];
    const status = first ? `在岗 · ${first.name}${workers.length > 1 ? `等 ${workers.length} 人` : ""}` : "暂无在岗村民";
    residentCardText(ctx, staffing, status, 22, 14, width - 243, 52, 29, C.ink, true);
    const manage = ctx.ui.button(staffing, "查看安排", width - 205, 13, 183,
        () => ctx.open({ type: "people", rosterTarget: "factory", id: first?.id, preview: first?.id, rosterFocus: first?.id, back: page }), C.muted, 57);
    manage.name = "FactoryRosterLink";
    if (jobVacancyHints(state, blocked).SEWING) ctx.ui.actionBadge(manage, "SewingAssignmentHint");

    const footer = height - v.footer + 10;
    ctx.ui.coinCost(box, state, cost, UI.inset + 41, footer + 3, 195, 55);
    const upgrade = ctx.ui.button(box, "升级电子厂", box.width - UI.inset - 272, footer, 272, () => {
        const nextSlots = sewingSlots(level + 1);
        const contribution = level % SEWING.nightUpgradeLevels === 0 ? "每人守夜贡献 +1" : "每两级提高每人的守夜贡献";
        const detail = nextSlots > slots ? `岗位 ${growthPreview(slots, nextSlots)} · ${contribution}` : contribution;
        ctx.confirmSpend({ title: "升级电子厂", actionText: "确认升级", image: FACTORY_FRAME, detail,
            coins: cost.coins, showBadge: true }, () => ctx.send({ type: "BUILD", kind: "FACTORY" }));
    }, C.gold, 61, !blocked && reason === null);
    if (!blocked && !reason) ctx.ui.actionBadge(upgrade, "FactoryUpgradeHint");
    if (reason && state.coins >= cost.coins) ctx.ui.label(box, reason, UI.inset + 31, footer - 27, 228, 21, C.red, true, 35);
}
