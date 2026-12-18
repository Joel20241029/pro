import { drawEndless } from "./EndlessPanels";
import { GameState } from "../../game/GameState";
import { C, UI } from "../UiTheme";
import { coinReason } from "../ViewText";
import { DAILY_GIFT_ITEM } from "../../game/DailyRation";
import { ITEMS } from "../../config/ShopConfig";
import { PanelContext } from "./PanelContext";

/** 启动、恢复和离开守夜都使用插图与独立操作区。 */
const STATUS = { artY: 119, art: 130, copyY: 263, copyHeight: 76, footer: 359 } as const;
function statusBox(ctx: PanelContext, title: string, copy: string, image: string, width: number,
    footer: number = STATUS.footer, buttonHeight: number = UI.action.height) {
    const box = ctx.modal(title, "", false, { width, height: footer + buttonHeight + UI.action.bottom });
    ctx.ui.image(box, "ui_ray_blue", (width - STATUS.art) / 2, STATUS.artY, STATUS.art);
    ctx.ui.image(box, image, (width - STATUS.art) / 2 + 15, STATUS.artY + 15, STATUS.art - 30);
    if (copy) {
        const label = ctx.ui.label(box, copy, 36, STATUS.copyY, width - 72, 28, C.ink, false, STATUS.copyHeight);
        label.align = "center"; label.valign = "middle";
    }
    return box;
}
export function drawBoot(ctx: PanelContext) {
    const b = ctx.game.boot;
    if (ctx.game.saves.pending) {
        drawPending(ctx);
        return;
    }
    if (b?.kind === "recover") {
        const buttonY = STATUS.footer;
        const box = statusBox(ctx, "发现一份可恢复进度", "另一份存档损坏。可从有效进度继续。", "icon_journal", 620);
        ctx.ui.centerButton(box, `恢复第 ${b.state.day} 天的村落`, buttonY, () => ctx.game.recover(), C.gold, true, 370);
        return;
    }
    if (b?.kind === "incompatible") {
        const buttonY = STATUS.footer + 48;
        const box = statusBox(ctx, "存档版本已变化", b.reason, "icon_journal", 620, buttonY);
        ctx.ui.label(box, "重新开村将从第一天开始", 34, 343, box.width - 68, 27, C.red, true, 45).align = "center";
        ctx.ui.centerButton(box, "重新开村", buttonY, () => ctx.game.newVillage(true), C.red);
        return;
    }
    if (b?.kind === "blocked") {
        const retryY = STATUS.footer, resetY = retryY + UI.action.height + 16;
        const box = statusBox(ctx, "进度需要核对", b.reason, "icon_journal", 620, b.canReset ? resetY : retryY);
        ctx.ui.centerButton(box, "重新读取", retryY, () => ctx.game.loadOrCreateVillage(), C.gold);
        if (b.canReset)
            ctx.ui.centerButton(box, "放弃进度并开村", resetY, () => ctx.game.newVillage(true), C.red);
        return;
    }
    if (b?.kind === "new" && ctx.game.error)
        drawPending(ctx, () => ctx.game.loadOrCreateVillage());
}
export function drawPending(ctx: PanelContext, retry = () => ctx.game.retry()) {
    const buttonY = STATUS.footer + 50, width = 620;
    const box = statusBox(ctx, "正在核对保存结果", "重试会核对同一笔操作。", "icon_journal", width, buttonY);
    const message = ctx.game.error || "正在保存…";
    if (coinReason(message)) ctx.ui.costReason(box, message, 40, 339, width - 80, 62, 26);
    else ctx.ui.label(box, message, 40, 339, width - 80, 26, C.red, false, 62).align = "center";
    ctx.ui.centerButton(box, "重试保存", buttonY, retry, C.gold);
}
export function drawNightExitConfirm(ctx: PanelContext, s: GameState) {
    const width = 620, y = STATUS.footer, gap = 12;
    const battle = ctx.game.battle;
    if (ctx.game.endless) {
        const box = statusBox(ctx, "结束无尽挑战？", ctx.game.endless.flow ? "保留本局击杀纪录和已获得的杂物。" : "已守住的波数和已入库的杂物会保留。", "gate_stone_closed", width, y, UI.action.pairHeight);
        ctx.ui.button(box, "继续守村", 36, y, 263, () => ctx.close(), C.green, UI.action.pairHeight);
        ctx.ui.button(box, "结束挑战", 321, y, 263, () => ctx.game.abandonNight("VILLAGE", battle), C.red, UI.action.pairHeight);
        return;
    }
    const available = !!s.night?.returnPoint;
    const text = !available ? "这场旧版防守缺少战前记录。\n下一场防守就可以使用退出。" :
        s.wave?.special ? "重来或回村都不会中断连胜。\n回村后仍可挑战本场附加关。" : "重来会从本场开战时重新开始。\n退出会回到开战前的村庄。";
    const box = statusBox(ctx, available ? "离开本次守村？" : "本场暂不可退出", text, "gate_stone_closed", width, y, UI.action.pairHeight);
    if (!available) {
        ctx.ui.centerButton(box, "继续守村", y, () => ctx.close(), C.muted, true, 240, UI.action.pairHeight);
        return;
    }
    const buttonWidth = (width - 2 * UI.inset - 2 * gap) / 3;
    ctx.ui.button(box, "继续守村", UI.inset, y, buttonWidth, () => ctx.close(), C.muted, UI.action.pairHeight);
    ctx.ui.button(box, "重来本关", UI.inset + buttonWidth + gap, y, buttonWidth,
        () => ctx.game.abandonNight("RESTART", battle), C.gold, UI.action.pairHeight);
    ctx.ui.button(box, "退出到村庄", width - UI.inset - buttonWidth, y, buttonWidth,
        () => ctx.game.abandonNight("VILLAGE", battle), C.red, UI.action.pairHeight);
}
/** 保存、每日礼和回前台先处理，随后是结算，再接失败、清晨或普通界面。 */
export function drawSessionPanel(ctx: PanelContext, s: GameState, drawResult?: () => boolean, safeHeight = UI.panelHeight as number) {
    if (ctx.game.saves.pending)
        drawPending(ctx);
    else if (ctx.game.dailyRationDate !== null) {
        const gift = ITEMS[DAILY_GIFT_ITEM];
        const buttonY = 415, buttonHeight = 82;
        const box = ctx.modal("每日村礼", "", false, { width: 540, height: buttonY + buttonHeight + UI.action.bottom });
        ctx.ui.image(box, "ui_ray_gold", 191, 109, 158);
        ctx.ui.image(box, gift.icon, 212, 130, 116);
        ctx.ui.label(box, gift.name + " ×1", 34, 271, 472, 57, C.cream, true, 66).align = "center";
        ctx.ui.label(box, "领进背包，每天一次", 34, 347, 472, 26, C.muted, false, 45).align = "center";
        ctx.ui.centerButton(box, ctx.game.pauses.has("WAIT_RESUME") ? "确认并继续" : "确认领取", buttonY, () => ctx.game.claimDailyRation(), C.gold, true, 292, buttonHeight);
    }
    else if (ctx.game.pauses.has("WAIT_RESUME")) {
        const buttonY = STATUS.footer, buttonHeight = 82;
        const box = statusBox(ctx, "欢迎回来", "村庄已暂停。点继续回到离开前的进度。", "icon_population", 540, buttonY, buttonHeight);
        ctx.ui.centerButton(box, "继续游戏", buttonY, () => { ctx.game.resume("WAIT_RESUME"); ctx.refresh(); }, C.gold, true, 286, buttonHeight);
    }
    else if (ctx.game.endless && !ctx.game.pauses.has("BACKGROUND")) {
        if (ctx.game.endlessBlocked) drawEndless(ctx, safeHeight);
        else if (ctx.current?.type === "nightExit") ctx.draw(s, ctx.current);
    }
    else if (!ctx.game.pauses.has("BACKGROUND") && drawResult?.()) return;
    // 切后台只释放已打开的开放域；回前台点“继续游戏”后再请求授权与绘制。
    else if (ctx.current && !ctx.game.pauses.has("BACKGROUND"))
        ctx.draw(s, ctx.current);
}
