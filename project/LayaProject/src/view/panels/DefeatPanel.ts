import { populationCounts } from "../../game/Population";
import type { GameState } from "../../game/GameState";
import { GATE_CLOSED_FRAME } from "../BuildingLayout";
import { amount } from "../ViewText";
import { C, UI } from "../UiTheme";
import type { PanelContext } from "./PanelContext";
import { cardArt, residentCardText } from "./PanelCards";

/** 统计卡与重新开村按钮之间保留 18 个逻辑像素。底部沿用通用留白。 */
const DEFEAT = { buttonGap: 18, buttonWidth: 448, buttonHeight: 82, historyTop: 474, historyHeight: 54 } as const;

export function drawGameOver(ctx: PanelContext, state: GameState) {
    if (ctx.current?.type === "restart") {
        ctx.draw(state, ctx.current);
        return;
    }
    const buttonY = DEFEAT.historyTop + DEFEAT.historyHeight + DEFEAT.buttonGap;
    const box = ctx.modal("守村失败", "", false, { width: UI.panelWidth, height: buttonY + DEFEAT.buttonHeight + UI.action.bottom });
    const card = (name: string, y: number, height: number) => {
        const node = new Laya.Sprite();
        node.name = name;
        node.pos(UI.inset, y).size(UI.contentWidth, height);
        ctx.art.panel(node, "panel_card", node.width, node.height);
        box.addChild(node);
        return node;
    };
    const text = residentCardText.bind(null, ctx);
    const score = card("DefeatScore", 118, 174);
    cardArt(ctx, score, GATE_CLOSED_FRAME, 18, 12, 231, 149, C.paper);
    text(score, "本局守住", 270, 29, 237, 47, 32, C.muted, true);
    text(score, String(state.completed), 270, 69, 233, 78, 64, C.green, true).align = "right";
    text(score, "波", 514, 87, 54, 44, 32, C.green, true);

    const stat = (node: Laya.Sprite, x: number, width: number, name: string, value: number, unit: string) => {
        text(node, name, x, 61, width, 33, 26, C.muted).align = "center";
        text(node, `${amount(value, true)} ${unit}`, x, 94, width, 44, 37, C.ink, true).align = "center";
    };
    const village = card("DefeatVillage", 307, 152);
    text(village, "本局村庄", 26, 12, 300, 44, 33, C.ink, true);
    village.graphics.drawLine(204, 65, 204, 136, "#e3c88c", 2);
    village.graphics.drawLine(396, 65, 396, 136, "#e3c88c", 2);
    stat(village, 20, 184, "村民", populationCounts(state).total, "人");
    stat(village, 208, 184, "迎来孩子", state.stats.births, "人");
    stat(village, 396, 184, "荣休村民", state.stats.retirees, "位");
    const history = card("DefeatHistory", DEFEAT.historyTop, DEFEAT.historyHeight);
    text(history, `最长坚守 ${state.legacy.bestNight} 波`, 22, 9, 260, 36, 25, C.muted).align = "center";
    text(history, `累计出生 ${amount(state.legacy.births, true)} 人`, 310, 9, 263, 36, 25, C.muted).align = "center";

    ctx.ui.centerButton(box, "重新开村", buttonY, () => ctx.open({ type: "restart" }),
        C.gold, true, DEFEAT.buttonWidth, DEFEAT.buttonHeight);
}
