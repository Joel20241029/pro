import type { Panel, PanelContext, ShopCatalogPage } from "./PanelContext";

/** 商城四页按同一顺序生成标签、直达入口和购买列表；调整顺序不能改变卡册内部的三个分组。 */
export const SHOP_PAGES = ["items", "battle", "ammo", "draw"] as const;
export const SHOP_DRAW_TAB = SHOP_PAGES.indexOf("draw");
export const SHOP_BATTLE_TAB = SHOP_PAGES.indexOf("battle");
export const SHOP_AMMO_TAB = SHOP_PAGES.indexOf("ammo");

export function openCardShop(ctx: PanelContext, back: Panel, page?: ShopCatalogPage) {
    ctx.open({ type: "shop", tab: SHOP_DRAW_TAB, back, ...(page ? { shopCatalog: { page, scroll: {} } } : {}) });
}
