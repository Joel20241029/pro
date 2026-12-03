import type { Panel, PanelContext } from "./PanelContext";

/** 所有抽卡链接落在商城第三个标签的通用彩蛋券。 */
export const SHOP_DRAW_TAB = 2;

export function openCardShop(ctx: PanelContext, back: Panel) {
    ctx.open({ type: "shop", tab: SHOP_DRAW_TAB, back });
}
