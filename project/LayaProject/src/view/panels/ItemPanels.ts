import { AMMO_SUPPLY, TOWER_AMMO } from "../../config/DefenseConfig";
import { itemDefinition, ITEMS, LIANG_ESSENCE, LIANG_INDULGENCE, PATROL_RATION, SHOP_PRODUCTS } from "../../config/ShopConfig";
import { BATTLE_LOOT, battleLootItem } from "../../config/BattleLootConfig";
import { SHOP_DRAW_TAB } from "./CardDrawNavigation";
import { drawShopCardOffers, shopDrawReady } from "./ShopCardDraw";
import { PATROL_MODE } from "../../config/PatrolConfig";
import { patrolSkillStars } from "../../game/PatrolSkills";
import { featureUnlocked } from "../../config/DailyTaskConfig";
import { gateRepairQuote } from "../../game/Growth";
import { GameState } from "../../game/GameState";
import { ammoRemaining } from "../../game/AmmoSupply";
import type { GameSession } from "../../game/GameSession";
import { essenceTargets, heroEssenceTargets, gateKitUnavailable, patrolItemUnavailable } from "../../game/ShopRules";
import { actionHintsBlocked } from "../ActionHints";
import { replayButtonPress } from "../ButtonFeedback";
import { ScrollList } from "../ScrollList";
import { C, UI } from "../UiTheme";
import { amount, coloredName } from "../ViewText";
import { Panel, PanelContext } from "./PanelContext";

/** 商城大图单列，背包三列。选择道具后在同一滚动区域显示操作。 */
const LAYOUT = { gutter: 24, insetBottom: UI.action.bottom, shopHeight: 720, cardShopHeight: 1040, backpackHeight: 792,
    // 淡紫儿卡册固定一行，面板到旋转卡下方收边。
    patrolCardShopHeight: 836,
    // 审稿图的商城标签和列表位置。缩短安全区时只压缩列表视口，可继续滚动。
    shopTabs: { top: 115, height: 60, gap: 14, icon: 38 }, shopListTop: 202,
    shopRow: 216, itemIcon: 100, bagListTop: 192, bagTile: 176, bagIcon: 88, detail: 132, target: 112, rowGap: 12, emptyIcon: 112,
    // 弹药卡给底部按钮留白，描述区随按钮上移；确认窗紧凑排列说明、价格和确认操作。
    ammoRow: { actionTop: 136, copyTop: 56, copyHeight: 80 },
    purchaseConfirm: { height: 360, copyTop: 108, priceTop: 178, footer: 242 },
    // 道具和杂物共用三列。常规高度容纳三行，杂物用最后一行的空间固定展示两个售价与操作。
    columns: 3, loot: { footer: 164, footerGap: 24, sellHeight: 80 }
} as const;
const BACKPACK_TABS = [
    { page: "items", title: "道具", node: "BackpackItemsTab" },
    { page: "loot", title: "杂物", node: "BackpackLootTab" },
] as const;

/** 按商城现有 ammo 字段分组。新打开的商城默认展示第一项消耗品。 */
const SHOP_TABS: ReadonlyArray<{ title: string; icon: string; ammo?: boolean }> = [
    { title: "消耗品", icon: "icon_backpack", ammo: false },
    { title: "弹药", icon: TOWER_AMMO.STONE.icon, ammo: true },
    { title: "抽卡", icon: "hero_egg_machine" }
] as const;
export const SHOP_AMMO_TAB = SHOP_TABS.findIndex(tab => tab.ammo === true);

type Product = typeof SHOP_PRODUCTS[number];
function backpackAction(state: GameState, id: string, hasEssenceTarget: boolean) {
    const patrolItem = id === PATROL_RATION.id || id === LIANG_INDULGENCE.id ? id : undefined;
    const essence = id === LIANG_ESSENCE.id, repair = id === "gate_kit";
    const reason = patrolItem ? patrolItemUnavailable(state, patrolItem)
        : repair ? gateKitUnavailable(state) : essence && !hasEssenceTarget ? "没有可使用的英雄或村民" : null;
    return { patrolItem, repair, reason, enabled: !!(patrolItem || essence || repair) && reason === null };
}

/** 道具增益和购买的 HUD、列表、确认按钮共用同一套当前可操作条件。 */
function purchaseReady(state: GameState, offer: Product, inventory: Record<string, number> | undefined) {
    return state.coins >= offer.coins && (offer.ammo
        ? ammoRemaining(state, offer.ammo) === 0
        : !!inventory && Number.isSafeInteger((inventory[offer.id] ?? 0) + 1));
}

/** 角标仅提示能提交的操作。读取失败时保留已打开界面原有的存档错误提示。 */
export function backpackInventory(game: GameSession) {
    try { return game.villageItems.backpack().items; }
    catch { return undefined; }
}

export function itemActionHints(game: GameSession, state: GameState, blocked: boolean) {
    if (blocked || state.phase !== "DAY") return { backpack: false, shop: false };
    const bagOpen = featureUnlocked(state.legacy.bestNight, "backpack");
    const shopOpen = featureUnlocked(state.legacy.bestNight, "shop");
    const inventory = bagOpen || shopOpen ? backpackInventory(game) : undefined;
    const hasTarget = !!inventory?.[LIANG_ESSENCE.id] && (essenceTargets(state).length > 0 || heroEssenceTargets(state).length > 0);
    const sellable = state.battleLoot && Object.keys(state.battleLoot).length > 0;
    const backpack = bagOpen && (sellable || !!inventory && Object.keys(inventory).some(id => backpackAction(state, id, hasTarget).enabled));
    let shop = shopOpen && shopDrawReady(state);
    if (shopOpen && SHOP_PRODUCTS.some(offer => purchaseReady(state, offer, inventory))) {
        try { game.villageItems.shop(); shop = true; }
        catch { /* 商城列表已有读取错误的处理。 */ }
    }
    return { backpack, shop };
}

function message(ctx: PanelContext, box: Laya.Sprite, icon: string, text: string, top: number = LAYOUT.bagListTop) {
    const y = (top + box.height) / 2 - 94, size = LAYOUT.emptyIcon;
    ctx.ui.image(box, icon, (box.width - size) / 2, y, size);
    ctx.ui.label(box, text, UI.inset, y + size + 12, UI.contentWidth, 30, C.cream, true, 52).align = "center";
}

/** 同一格的图标、名称、数量和选框只排一次。空格不绑定操作，也不进入库存。 */
function drawBagSlot(ctx: PanelContext, parent: Laya.Sprite, column: number, y: number,
    entry: [string, number] | undefined, loot: boolean, selectedId?: string) {
    const { columns, rowGap, bagTile, bagIcon } = LAYOUT;
    const width = (UI.contentWidth - UI.scrollGutter - (columns - 1) * rowGap) / columns;
    const tile = parent.addChild(new Laya.Sprite()).size(width, bagTile).pos(column * (width + rowGap), y);
    ctx.art.panel(tile, "panel_card", width, bagTile);
    if (!entry) {
        tile.name = "BackpackEmptySlot";
        tile.mouseEnabled = false;
        tile.alpha = .55;
        return tile;
    }
    const [id, count] = entry;
    const item = loot ? battleLootItem(id)! : itemDefinition(id) ?? { icon: "icon_backpack", name: "待识别道具" };
    tile.name = (loot ? "BackpackLoot:" : "BackpackItem:") + id;
    ctx.ui.choiceState(tile, selectedId === id);
    ctx.ui.image(tile, item.icon, (width - bagIcon) / 2, 11, bagIcon);
    const inset = UI.frameText.compactX;
    const name = ctx.ui.label(tile, item.name, inset, 104, width - 2 * inset, 26, C.ink, true, 33);
    const quantity = ctx.ui.label(tile, `×${count}`, inset, 137, width - 2 * inset, 24, C.muted, true, 33);
    for (const label of [name, quantity]) {
        label.align = "center"; label.wordWrap = false; label.overflow = Laya.Text.SHRINK;
    }
    return tile;
}

/** 杂物按行虚拟化，底栏固定。单卖只绑定选中的库存键，绝不向单卖传入全卖的 undefined。 */
function drawLootPage(ctx: PanelContext, state: GameState, panel: Panel, box: Laya.Sprite, canOperate: boolean) {
    const entries = Object.entries(state.battleLoot ?? {}), spec = LAYOUT.loot;
    const { columns, rowGap, bagTile, bagListTop } = LAYOUT;
    const width = UI.contentWidth - UI.scrollGutter, step = bagTile + rowGap;
    const footerY = box.height - spec.footer - LAYOUT.insetBottom;
    const viewport = entries.length ? footerY - bagListTop - spec.footerGap : box.height - LAYOUT.insetBottom - bagListTop;
    const rows = Math.max(Math.floor((viewport + rowGap) / step), Math.ceil(entries.length / columns));
    const contentHeight = rows * step - rowGap;
    const list = new ScrollList(UI.contentWidth, viewport, contentHeight, panel.lootScroll, y => panel.lootScroll = y);
    list.name = "BackpackLootList";
    list.pos(UI.inset + (contentHeight <= viewport ? UI.scrollGutter / 2 : 0), bagListTop); box.addChild(list);
    const selected = entries.find(([id]) => id === panel.lootId)?.[0];
    if (!selected) delete panel.lootId;
    list.setVirtualRows(rows, step, (index, row) => {
        row.size(width, bagTile);
        for (let col = 0; col < columns; col++) {
            const entry = entries[index * columns + col];
            const tile = drawBagSlot(ctx, row, col, 0, entry, true, selected);
            if (!entry) continue;
            ctx.ui.bindClick(tile, () => {
                if (ctx.current !== panel || panel.lootId === entry[0]) return;
                panel.lootId = entry[0];
                ctx.refresh();
            });
        }
    });
    if (!entries.length) return;
    const footer = box.addChild(new Laya.Sprite()).pos((box.width - width) / 2, footerY).size(width, spec.footer);
    footer.name = "BackpackLootTotal";
    const total = entries.reduce((sum, [, count]) => sum + count * BATTLE_LOOT.saleCoins, 0);
    const buttonWidth = (width - rowGap) / 2, right = buttonWidth + rowGap;
    const caption = selected ? battleLootItem(selected)!.name : "点选杂物";
    const name = ctx.ui.label(footer, caption, 0, 0, buttonWidth, 25, C.ink, true, 34);
    name.align = "center"; name.wordWrap = false; name.overflow = Laya.Text.SHRINK;
    ctx.ui.label(footer, "全部杂物", right, 0, buttonWidth, 25, C.ink, true, 34).align = "center";
    ctx.ui.iconValue(footer, "icon_coin", String(BATTLE_LOOT.saleCoins), 0, 34, buttonWidth, 38, C.timber, 26);
    ctx.ui.iconValue(footer, "icon_coin", String(total), right, 34, buttonWidth, 38, C.timber, 26);
    const y = spec.footer - spec.sellHeight;
    const sell = ctx.ui.button(footer, "出售 1 件", 0, y, buttonWidth, () => {
        if (ctx.current === panel && selected && panel.lootId === selected) ctx.game.sellBattleLoot(selected);
    }, C.green, spec.sellHeight, canOperate && !!selected);
    sell.name = selected ? `SellBattleLoot:${selected}` : "SellBattleLoot";
    const sellAll = ctx.ui.button(footer, "一键出售", right, y, buttonWidth,
        () => { if (ctx.current === panel) ctx.game.sellBattleLoot(); }, C.gold, spec.sellHeight, canOperate);
    sellAll.name = "SellAllBattleLoot";
}

export function drawItemPanel(ctx: PanelContext, state: GameState, panel: Panel, availableHeight: number) {
    if (panel.type === "itemOffer" || panel.type === "essenceConfirm") {
        drawItemAction(ctx, state, panel);
        return;
    }
    const shop = panel.type === "shop", title = shop ? "商城" : "背包";
    const spec = LAYOUT;
    const drawHeight = panel.shopCatalog?.page === "patrol" ? spec.patrolCardShopHeight : spec.cardShopHeight;
    const targetHeight = shop ? panel.tab === SHOP_DRAW_TAB ? drawHeight : spec.shopHeight : spec.backpackHeight;
    const height = Math.min(targetHeight, availableHeight - spec.gutter * 2);
    const box = ctx.modal(title, "", true, { width: UI.panelWidth, height }, shop
        ? "选择抽取张数，确认费用后开奖。卡册分为英雄、淡紫儿技能和战技，获得的卡会点亮。其他商品可查看详情和费用。"
        : "格子下方显示数量。精华需选定英雄或村民并确认后使用。在「杂物」点选格子可出售 1 件，一键出售会卖掉全部杂物。");
    const canOperate = state.phase === "DAY" && !actionHintsBlocked(ctx.game);
    if (shop) {
        if (panel.back) ctx.ui.backButton(box, () => ctx.open(panel.back!, true));
        const tab = panel.tab ?? 0, tabs = spec.shopTabs;
        const inventory = canOperate && tab !== SHOP_DRAW_TAB ? backpackInventory(ctx.game) : undefined;
        const enabled = canOperate && featureUnlocked(state.legacy.bestNight, "shop");
        const purchasable = (product: Product) => enabled && purchaseReady(state, product, inventory);
        const tabWidth = (UI.contentWidth - (SHOP_TABS.length - 1) * tabs.gap) / SHOP_TABS.length;
        const groups = SHOP_TABS.map(entry => SHOP_PRODUCTS.filter(product => (product.ammo !== undefined) === entry.ammo));
        SHOP_TABS.forEach(({ title, icon }, i) => {
            const button = ctx.ui.tabButton(box, title, UI.inset + i * (tabWidth + tabs.gap), tabs.top, tabWidth, tabs.height, tab === i, () => {
                if (tab === i) return;
                panel.tab = i;
                panel.tabFeedback = true;
                ctx.refresh();
            });
            ctx.ui.buttonIcon(button, icon, tabs.icon);
            if (i === SHOP_DRAW_TAB) button.name = "OpenCardShop";
            if (i === tab && panel.tabFeedback) { replayButtonPress(button); delete panel.tabFeedback; }
            if ((i === SHOP_DRAW_TAB ? enabled && shopDrawReady(state) : i !== tab && groups[i].some(purchasable)))
                ctx.ui.actionBadge(button, "ShopTabActionHint");
        });
        if (tab === SHOP_DRAW_TAB) {
            drawShopCardOffers(ctx, state, panel, box, spec.shopListTop - 10, spec.insetBottom);
            return;
        }
        try { ctx.game.villageItems.shop(); }
        catch { message(ctx, box, "icon_shop", "商城存档暂时无法读取", spec.shopListTop); return; }
        const products = groups[tab];
        if (!products.length) {
            const { title, icon } = SHOP_TABS[tab];
            message(ctx, box, icon, `暂无上架${title}`, spec.shopListTop);
            return;
        }
        const step = spec.shopRow + spec.rowGap;
        const scroll = panel.shopScroll ??= [];
        const list = new ScrollList(UI.contentWidth, height - spec.shopListTop - spec.insetBottom,
            products.length * step - spec.rowGap, scroll[tab], y => scroll[tab] = y);
        list.pos(UI.inset, spec.shopListTop); box.addChild(list);
        list.setVirtualRows(products.length, step, (index, row) => {
            const product = products[index], { id } = product, item = ITEMS[id], width = UI.contentWidth - UI.scrollGutter;
            const remaining = product.ammo ? ammoRemaining(state, product.ammo) : 0;
            row.name = `ShopProduct:${id}`;
            row.size(width, spec.shopRow);
            ctx.art.panel(row, "panel_card", width, spec.shopRow);
            ctx.ui.image(row, item.icon, 18, (spec.shopRow - spec.itemIcon) / 2, spec.itemIcon);
            const textX = 138, actionWidth = product.ammo ? 160 : 116, actionX = width - actionWidth - 17, textWidth = width - textX - 21;
            const title = ctx.ui.label(row, item.name, textX, 14, textWidth - UI.cellActionDot.clearRight, 33, C.ink, true, 43);
            title.wordWrap = false; title.overflow = Laya.Text.SHRINK;
            const description = ctx.ui.label(row, item.description, textX, product.ammo ? spec.ammoRow.copyTop : 62, textWidth,
                25, C.muted, false, product.ammo ? spec.ammoRow.copyHeight : 84);
            description.name = "ShopProductEffect";
            description.valign = "top"; description.leading = 3; description.overflow = Laya.Text.SHRINK;
            const priceWidth = actionX - textX - 14;
            const actionTop = product.ammo ? spec.ammoRow.actionTop : 148;
            if (!remaining) ctx.ui.coinCost(row, state, product, textX, actionTop + 9, priceWidth, 39);
            else ctx.ui.label(row, `剩余 ${remaining} 场`, textX, actionTop + 9, priceWidth, 24, C.green, true, 39);
            ctx.ui.button(row, remaining ? "详情" : product.ammo ? `补给 ${AMMO_SUPPLY.pack} 场` : "购买", actionX, actionTop, actionWidth,
                () => ctx.open({ type: "itemOffer", id, back: panel }), remaining ? C.muted : C.gold, 62);
            if (purchasable(product)) ctx.ui.cellActionBadge(row, "ShopOfferHint");
        });
        return;
    }

    const page = panel.backpackPage ?? "items", tabs = spec.shopTabs;
    const tabWidth = (UI.contentWidth - tabs.gap) / BACKPACK_TABS.length;
    BACKPACK_TABS.forEach(({ page: entry, title: label, node }, index) => {
        const button = ctx.ui.tabButton(box, label, UI.inset + index * (tabWidth + tabs.gap), tabs.top, tabWidth, tabs.height, page === entry, () => {
            if (ctx.current !== panel || page === entry) return;
            panel.backpackPage = entry;
            panel.tabFeedback = true;
            ctx.refresh();
        });
        button.name = node;
        if (entry === "loot" && page !== entry && canOperate && state.battleLoot && Object.keys(state.battleLoot).length)
            ctx.ui.actionBadge(button, "BackpackLootHint");
        if (page === entry && panel.tabFeedback) { replayButtonPress(button); delete panel.tabFeedback; }
    });
    if (page === "loot") {
        drawLootPage(ctx, state, panel, box, canOperate);
        return;
    }

    let entries: [string, number][];
    try { entries = Object.entries(ctx.game.villageItems.backpack().items); }
    catch { message(ctx, box, "icon_backpack", "背包存档暂时无法读取"); return; }
    const { columns } = spec, width = UI.contentWidth - UI.scrollGutter;
    const heroes = entries.some(([id]) => id === LIANG_ESSENCE.id) ? heroEssenceTargets(state) : [];
    const targets = entries.some(([id]) => id === LIANG_ESSENCE.id) ? essenceTargets(state).sort((a, b) => a.nights - b.nights) : [];
    const selected = entries.find(([id]) => id === panel.id);
    const essenceSelected = selected?.[0] === LIANG_ESSENCE.id;
    const heroTab = (panel.tab ?? (heroes.length ? 0 : 1)) === 0;
    const recipients = !essenceSelected ? [] : heroTab ? heroes.map(hero => ({
        id: hero.actorId, portrait: hero.portrait, name: hero.name,
        note: `剩 ${state.heroCards!.living[hero.actorId]!.years} 天 · 不限使用次数`
    })) : targets.map(target => ({
        id: target.id, portrait: ctx.art.portraitId(target), name: coloredName(target),
        note: `距退休 ${target.nights} 天 · 还可用 ${LIANG_ESSENCE.maxUses - (target.retirementDelayUses ?? 0)} 次`
    }));
    const hasTarget = heroes.length + targets.length > 0;
    const gridStep = spec.bagTile + spec.rowGap, targetStep = spec.target + spec.rowGap;
    const viewport = height - spec.bagListTop - spec.insetBottom;
    // 展开详情时先让出空格所占空间，避免空行把使用按钮挤出屏幕。
    const freeHeight = viewport - (selected ? spec.detail + spec.rowGap : 0);
    const rows = Math.max(Math.floor((freeHeight + spec.rowGap) / gridStep), Math.ceil(entries.length / columns));
    const detailY = rows * gridStep;
    const targetY = detailY + spec.detail + spec.rowGap + 64;
    const contentHeight = essenceSelected ? targetY + Math.max(1, recipients.length) * targetStep - spec.rowGap
        : selected ? detailY + spec.detail : detailY - spec.rowGap;
    const list = new ScrollList(UI.contentWidth, viewport, contentHeight, panel.scroll, y => panel.scroll = y);
    list.pos(UI.inset + (contentHeight <= viewport ? UI.scrollGutter / 2 : 0), spec.bagListTop); box.addChild(list);
    for (let index = 0; index < rows * columns; index++) {
        const entry = entries[index];
        const tile = drawBagSlot(ctx, list.content, index % columns, Math.floor(index / columns) * gridStep, entry, false, selected?.[0]);
        if (!entry) continue;
        const [id] = entry, { enabled } = backpackAction(state, id, hasTarget);
        ctx.ui.bindClick(tile, () => {
            if (ctx.current !== panel || panel.id === id) return;
            panel.id = id;
            panel.scroll = Math.max(panel.scroll ?? 0, Math.ceil(entries.length / columns) * gridStep + spec.detail - viewport);
            ctx.refresh();
        });
        if (canOperate && enabled && selected?.[0] !== id) ctx.ui.cellActionBadge(tile, "BackpackUseHint");
    }
    if (!selected) return;
    const [id] = selected, item = itemDefinition(id);
    const { patrolItem, repair, reason, enabled } = backpackAction(state, id, hasTarget);
    const detail = list.content.addChild(new Laya.Sprite()).pos(0, detailY).size(width, spec.detail);
    detail.name = `BackpackDetail:${id}`;
    ctx.art.panel(detail, "panel_card", width, spec.detail);
    const copyWidth = patrolItem || repair ? width - 172 : width - 36;
    ctx.ui.label(detail, item?.name ?? "待识别道具", 18, 11, copyWidth, 30, C.ink, true, 40);
    const description = patrolItem && !patrolSkillStars(state, PATROL_MODE.spin)
        ? "下次出战使用对应技能时生效" : item?.description ?? "库存已保留";
    const copy = ctx.ui.label(detail, description, 18, 51, copyWidth, 24, C.muted, false, reason ? 44 : 66);
    copy.wordWrap = true; copy.overflow = Laya.Text.SHRINK;
    if (reason) {
        const note = ctx.ui.label(detail, reason, 18, 96, copyWidth, 23, C.muted, false, 26);
        note.wordWrap = false; note.overflow = Laya.Text.SHRINK;
    }
    if ((patrolItem || repair) && item) {
        ctx.ui.button(detail, "使用", width - 139, 36, 122, () => {
            if (ctx.current !== panel) return;
            const quote = repair ? gateRepairQuote(state) : undefined;
            ctx.confirmSpend({ title: item.name, actionText: "确认使用", quantity: "消耗 1 件",
                detail: quote ? `城门耐久 ${amount(state.gate)} → ${amount(Math.min(quote.maximum, state.gate + quote.perRepair))}` : undefined },
                () => {
                    if (ctx.current !== panel) return;
                    if (repair) ctx.game.useGateKit();
                    else if (patrolItem) ctx.game.usePatrolItem(patrolItem);
                });
        }, C.gold, 62, canOperate && enabled);
        if (canOperate && enabled) ctx.ui.cellActionBadge(detail, "BackpackUseHint");
    }
    if (essenceSelected) {
        [`英雄 ${heroes.length}`, `村民 ${targets.length}`].forEach((label, index) => {
            const tabWidth = (width - 12) / 2;
            ctx.ui.tabButton(list.content, label, index * (tabWidth + 12), targetY - 60, tabWidth, 52, (index === 0) === heroTab, () => {
                panel.tab = index;
                panel.scroll = targetY - 60;
                ctx.refresh();
            });
        });
        if (!recipients.length) ctx.ui.label(list.content, heroTab ? "暂无在世英雄" : "暂无可延后退休的村民",
            15, targetY + 12, width - 30, 24, C.muted, true, 56).align = "center";
    }
    recipients.forEach((target, index) => {
        const row = list.content.addChild(new Laya.Sprite()).pos(0, targetY + index * targetStep).size(width, spec.target);
        row.name = `EssenceTarget:${target.id}`;
        ctx.art.panel(row, "panel_card", width, spec.target);
        ctx.ui.image(row, target.portrait, 11, 11, 90);
        const title = ctx.ui.label(row, target.name, 113, 10, width - 265, 29, C.ink, true, 43);
        title.wordWrap = false; title.overflow = Laya.Text.SHRINK;
        const notes = ctx.ui.label(row, target.note, 113, 59, width - 265, 24, C.muted, false, 37);
        notes.wordWrap = false; notes.overflow = Laya.Text.SHRINK;
        ctx.ui.button(row, "使用", width - 122 - UI.cellActionDot.clearRight, 25, 122, () => {
            if (ctx.current === panel) ctx.open({ type: "essenceConfirm", id: target.id, back: panel });
        }, C.gold, 62, canOperate && enabled);
        if (canOperate && enabled) ctx.ui.cellActionBadge(row, "EssenceSelectHint");
    });
}

function drawItemAction(ctx: PanelContext, state: GameState, panel: Panel) {
    const canOperate = state.phase === "DAY" && !actionHintsBlocked(ctx.game);
    const back = () => panel.back ? ctx.open(panel.back, true) : ctx.close();
    const centered = (box: Laya.Sprite, text: string, y: number, font = 27, height = 45, bold = false) => {
        const label = ctx.ui.label(box, text, UI.inset, y, UI.contentWidth, font, C.ink, bold, height);
        label.align = "center";
    };
    if (panel.type === "itemOffer") {
        const offer = SHOP_PRODUCTS.find(product => product.id === panel.id);
        if (!offer) return;
        const item = ITEMS[offer.id];
        const patrol = offer.id === PATROL_RATION.id || offer.id === LIANG_INDULGENCE.id;
        const hiddenSkill = patrol && !patrolSkillStars(state, PATROL_MODE.spin);
        const remaining = offer.ammo ? ammoRemaining(state, offer.ammo) : 0;
        const compact = remaining ? undefined : LAYOUT.purchaseConfirm;
        const box = ctx.modal(item.name, "", true, { width: UI.panelWidth, height: compact?.height ?? 648 },
            offer.lore && !hiddenSkill ? `村中传闻\n${offer.lore}` : undefined);
        ctx.ui.backButton(box, back);
        if (!compact) {
            const display = new Laya.Sprite();
            display.pos(UI.inset, 116); box.addChild(display);
            ctx.art.panel(display, "panel_card", UI.contentWidth, 267);
            display.graphics.drawEllipse(UI.contentWidth / 2, 133, 119, 109, "#ffe3ce", null, 0);
            ctx.ui.image(display, item.icon, (UI.contentWidth - 220) / 2, 23, 220);
        }
        const description = offer.ammo
            ? `${compact ? `补给 ${AMMO_SUPPLY.pack} 场？` : item.description}\n同种弹药全村共享，每场首次开火扣 1 场。`
            : "购买 1 件？";
        const copy = ctx.ui.label(box, description, UI.inset, compact?.copyTop ?? 385, UI.contentWidth, 26, C.ink, true, 71);
        copy.align = "center"; copy.valign = "middle"; copy.overflow = Laya.Text.SHRINK;
        const cost = box.addChild(new Laya.Sprite()), footer = compact?.footer ?? 536;
        cost.name = "ShopOfferPrice";
        cost.size(350, 56).pos((box.width - 350) / 2, compact?.priceTop ?? footer - 74);
        if (!compact) ctx.art.panel(cost, "panel_card", cost.width, cost.height);
        const affordable = state.coins >= offer.coins;
        if (remaining) centered(box, `剩余 ${remaining} 场`, footer - 71, 27, 50, true);
        else ctx.ui.iconValue(cost, "icon_coin", String(offer.coins), 0, 8, cost.width, 40, affordable ? C.timber : C.red, 25);
        let canBuy = false;
        if (canOperate && featureUnlocked(state.legacy.bestNight, "shop") && affordable && !remaining) {
            try {
                ctx.game.villageItems.shop();
                canBuy = purchaseReady(state, offer, offer.ammo ? undefined : backpackInventory(ctx.game));
            } catch { /* 交易暂不可用，商城列表保留具体的读取错误。 */ }
        }
        if (!remaining) ctx.ui.choiceAction(box, offer.ammo ? "确认补给" : "确认购买", footer + 30, () => {
            if (ctx.current === panel) ctx.game.buyItem(offer.id);
        }, canBuy ? undefined : !affordable ? "尔币不足" : !canOperate ? "备战时可购买" : "暂不可购买");
        return;
    }
    const targets = essenceTargets(state);
    const canUseEssence = canOperate && !!backpackInventory(ctx.game)?.[LIANG_ESSENCE.id];
    const target = targets.find(p => p.id === panel.id);
    const hero = heroEssenceTargets(state).find(entry => entry.actorId === panel.id);
    const box = ctx.modal("使用精华", "", false, { width: UI.panelWidth, height: 362 });
    const face = 66, identityY = 181, effectY = 225, actionY = 274;
    if (hero) {
        ctx.ui.image(box, hero.portrait, (box.width - face) / 2, 107, face);
        centered(box, `给${hero.name}使用 1 瓶`, identityY, 29, 43, true);
        centered(box, `随机延长寿命 ${LIANG_ESSENCE.minNights}–${LIANG_ESSENCE.maxNights} 天`, effectY, 27, 39);
    } else if (target) {
        ctx.ui.image(box, ctx.art.portraitId(target), (box.width - face) / 2, 107, face);
        centered(box, `给${target.name}使用 1 瓶`, identityY, 29, 43, true);
        centered(box, `随机延后退休 ${LIANG_ESSENCE.minNights}–${LIANG_ESSENCE.maxNights} 天`, effectY, 27, 39);
    } else centered(box, "此人当前无法使用道具", identityY);
    ctx.ui.button(box, "取消", 112, actionY, 158, back, C.muted, 62);
    const recipientId = hero?.actorId ?? target?.id;
    const confirm = ctx.ui.button(box, "确认使用", 335, actionY, 195,
        () => { if (recipientId && ctx.current === panel) ctx.game.useEssence(recipientId); }, C.gold, 62, !!recipientId && canUseEssence);
    if (recipientId && canUseEssence) ctx.ui.actionBadge(confirm, "EssenceConfirmHint");
}
