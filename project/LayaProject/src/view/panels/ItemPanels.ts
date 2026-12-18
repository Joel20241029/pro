import { AMMO_SUPPLY, TOWER_AMMO, PEA_BURST, STARFRUIT_WHEEL } from "../../config/DefenseConfig";
import { AIRDROP } from "../../config/AirdropConfig";
import { PAGER, REWIND, PERMIT, XUCHAO_CALL, battleItemUnlock, itemDefinition, ITEMS, LIANG_ESSENCE, SHOP_PRODUCTS, HORN, INCENSE, ENVELOPE, HANDA_NIGHT } from "../../config/ShopConfig";
import { SPECIAL_NIGHTS } from "../../config/SpecialNightConfig";
import { RULE } from "../../config/RuleConfig";
import { activeDailyTasks, favorTargets } from "../../game/DailyTaskState";
import { incenseChoices, incenseDay } from "../../game/SpecialWave";
import { taskCopy } from "./DailyTaskPanel";
import { BATTLE_LOOT, battleLootItem } from "../../config/BattleLootConfig";
import { SHOP_DRAW_TAB, SHOP_BATTLE_TAB, SHOP_PAGES } from "./CardDrawNavigation";
import { drawShopCardOffers, shopDrawReady } from "./ShopCardDraw";
import { featureUnlocked } from "../../config/DailyTaskConfig";
import { gateRepairQuote } from "../../game/Growth";
import { GameState } from "../../game/GameState";
import { ammoRemaining } from "../../game/AmmoSupply";
import type { GameSession } from "../../game/GameSession";
import { heroEssenceTargets, gateKitUnavailable, villageItemUnavailable, type VillageItemUse } from "../../game/ShopRules";
import { actionHintsBlocked } from "../ActionHints";
import { replayButtonPress } from "../ButtonFeedback";
import { ScrollList } from "../ScrollList";
import { C, UI } from "../UiTheme";
import { amount } from "../ViewText";
import { confirmBenefit, confirmLayout, confirmLine } from "./PanelCards";
import { drawShopStall, drawShopTile, shopBalance } from "./ShopStall";
import { rosterText, ROSTER_VIEW } from "./HeroRosterArt";
import { Panel, PanelContext } from "./PanelContext";

/** 商城四页沿用名册宽高和三列间距。短屏先缩短货架视口，再按安全区等比缩放。 */
const LAYOUT = { gutter: 24, insetBottom: UI.action.bottom, shopHeight: ROSTER_VIEW.height, minShopHeight: 972, backpackHeight: 792,
    bagTabs: { top: 115, height: 60, gap: 14 },
    shopTabs: { top: 115, height: 62, gap: 8, icon: 30, font: 23, inset: 32,
        badge: { size: 19, inset: 5 } }, shopListTop: 193,
    bagListTop: 192, bagTile: 176, bagIcon: 88, detail: 132, target: 112, rowGap: 12, emptyIcon: 112,
    // 道具和杂物共用三列。常规高度容纳三行，杂物用最后一行的空间固定展示两个售价与操作。
    columns: 3, loot: { footer: 164, footerGap: 24, sellHeight: 80 }
} as const;
const BACKPACK_TABS = [
    { page: "items", title: "道具", node: "BackpackItemsTab" },
    { page: "loot", title: "杂物", node: "BackpackLootTab" },
] as const;

/** 以同一份分组定义绘制等宽页签，避免 BP 机被非弹药筛选再次列到消耗品。 */
const SHOP_TABS = {
    items: { title: "消耗品", icon: "icon_backpack" },
    battle: { title: "战斗道具", icon: ITEMS[PAGER.id].icon },
    ammo: { title: "弹药", icon: TOWER_AMMO.STONE.icon },
    draw: { title: "抽卡", icon: "hero_egg_machine" }
} as const;
const SHOP_GROUPS = SHOP_PAGES.map(page => SHOP_PRODUCTS.filter(item =>
    (battleItemUnlock(item.id) !== undefined ? "battle" : item.ammo ? "ammo" : "items") === page));

type Product = typeof SHOP_PRODUCTS[number];
/** 货架底栏只说核心用途。数值与玩法配置同步，完整条件和使用方法见道具详情。 */
const SHOP_EFFECT: Record<Product["id"], string> = {
    [HANDA_NIGHT.id]: "下次守村变夜晚，韩达变身",
    [INCENSE.id]: "预约下一次特殊守村",
    [ENVELOPE.id]: "改任务为再守住 1 波",
    [HORN.id]: "招来 1 名劳力，需空床",
    [LIANG_ESSENCE.id]: `英雄延寿 ${LIANG_ESSENCE.minNights}–${LIANG_ESSENCE.maxNights} 天`,
    [PAGER.id]: `金伞 · 全村狂暴 ${AIRDROP.frenzy.seconds} 秒`,
    [REWIND.id]: `小怪退 ${REWIND.ordinary * 100}% · 首领和巨怪退 ${REWIND.boss * 100}%`,
    [XUCHAO_CALL.id]: `空降候补英雄 · 支援 ${XUCHAO_CALL.seconds} 秒`,
    [PERMIT.id]: "两种战技同时生效",
    ice_ammo: TOWER_AMMO.SLOW.effect,
    bamboo_ammo: TOWER_AMMO.PIERCE.effect,
    pea_ammo: `${PEA_BURST.chance}% 概率连发 ${PEA_BURST.rounds} 枚`,
    starfruit_ammo: `${STARFRUIT_WHEEL.chance}% 概率触发杨桃轮`,
    popcorn_ammo: "挂上玉米，爆花时弹射",
    gate_kit: ITEMS.gate_kit.description
};

function shopStatus(state: GameState, id: Product["id"]) {
    if (id === HANDA_NIGHT.id && state.handaNightReady) return "已生效 · 下次守村必为夜晚";
    if (id === INCENSE.id && state.reservedSpecial)
        return `已预约第 ${incenseDay(state)} 波 · ${SPECIAL_NIGHTS[state.reservedSpecial].name}`;
}

/** 购买确认卡的两行短说明与商品列表描述对应，使用同一商品 ID。只控制分行和显示单位。 */
const PURCHASE_COPY: Partial<Record<Product["id"], { heading: string; detail: string }>> = {
    [XUCHAO_CALL.id]: { heading: "获得 1 台召唤对讲机", detail: "呼叫成功即消耗，英雄不足不扣\n英雄技能花费照常" },
    [PERMIT.id]: { heading: "获得 1 张特批条", detail: "需装配两种战技\n第二招成功发动才消耗" },
    [REWIND.id]: { heading: "获得 1 盘旧磁带", detail: "每波限带 1 件\n点竹匾让怪物沿原路倒退" },
    [PAGER.id]: { heading: "获得 1 台 BP 机", detail: "每波限带 1 件\n呼叫即消耗，漏接不退还" },
    [HANDA_NIGHT.id]: { heading: "获得 1 件", detail: "下次为夜晚，韩达出战变身\n原本是夜晚时不消耗" },
    [HORN.id]: { heading: "获得 1 件", detail: "招来 1 名成年劳动力\n立即入住，占用 1 张空床" },
    [INCENSE.id]: { heading: "获得 1 件", detail: "两种特殊守村选一种\n预约下次符合条件的波次" },
    [ENVELOPE.id]: { heading: "获得 1 件", detail: "未完成任务改为再守住 1 波\n奖励不变，每天限 1 次" }
};

function backpackAction(state: GameState, id: string, hasEssenceTarget: boolean, date: string) {
    const essence = id === LIANG_ESSENCE.id, repair = id === "gate_kit";
    const village = id === HANDA_NIGHT.id || id === HORN.id || id === INCENSE.id || id === ENVELOPE.id;
    const reason = village ? villageItemUnavailable(state, id, date) :
        repair ? gateKitUnavailable(state) : essence && !hasEssenceTarget ? "暂无在世英雄" : null;
    return { repair, reason, enabled: (essence || repair || village) && reason === null };
}

/** 道具增益和购买的 HUD、列表、确认按钮共用同一套当前可操作条件。 */
function purchaseReady(state: GameState, offer: Product, inventory: Record<string, number> | undefined) {
    const unlock = battleItemUnlock(offer.id);
    if (unlock !== undefined && state.completed < unlock) return false;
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
    const hasTarget = !!inventory?.[LIANG_ESSENCE.id] && heroEssenceTargets(state).length > 0;
    const sellable = state.battleLoot && Object.keys(state.battleLoot).length > 0;
    const backpack = bagOpen && (sellable || !!inventory && Object.keys(inventory).some(id => backpackAction(state, id, hasTarget, game.taskDate).enabled));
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
    const singleCoin = ctx.ui.iconValue(footer, "icon_coin", String(BATTLE_LOOT.saleCoins), 0, 34, buttonWidth, 38, C.timber, 26);
    const allCoins = ctx.ui.iconValue(footer, "icon_coin", String(total), right, 34, buttonWidth, 38, C.timber, 26);
    const y = spec.footer - spec.sellHeight;
    const sell = ctx.ui.button(footer, "出售 1 件", 0, y, buttonWidth, () => {
        if (ctx.current !== panel || !selected || panel.lootId !== selected || ctx.game.saves.pending) return;
        ctx.prepareCoinClaim?.(singleCoin, BATTLE_LOOT.saleCoins);
        ctx.game.sellBattleLoot(selected);
    }, C.green, spec.sellHeight, canOperate && !!selected);
    sell.name = selected ? `SellBattleLoot:${selected}` : "SellBattleLoot";
    const sellAll = ctx.ui.button(footer, "一键出售", right, y, buttonWidth, () => {
        if (ctx.current !== panel || ctx.game.saves.pending) return;
        ctx.prepareCoinClaim?.(allCoins, total);
        ctx.game.sellBattleLoot();
    }, C.gold, spec.sellHeight, canOperate);
    sellAll.name = "SellAllBattleLoot";
}

export function drawItemPanel(ctx: PanelContext, state: GameState, panel: Panel, availableHeight: number) {
    if (panel.type === "itemOffer" || panel.type === "essenceConfirm") {
        drawItemAction(ctx, state, panel);
        return;
    }
    const shop = panel.type === "shop", title = shop ? "商城" : "背包";
    const spec = LAYOUT;
    const combatPage = shop && panel.tab === SHOP_BATTLE_TAB;
    const available = availableHeight - spec.gutter * 2;
    const height = shop ? Math.max(spec.minShopHeight, Math.min(spec.shopHeight, available)) : Math.min(spec.backpackHeight, available);
    const box = ctx.modal(title, "", true, { width: UI.panelWidth, height }, shop
        ? "点商品看效果，点「详情」了解用法，确认后才扣费。每波限带一件战斗道具，备战时选择，点竹匾使用。弹药用完才能补给。抽卡页的卡册分类只用于查看收藏。"
        : "韩达夜里不是人让下次守村变为夜晚。大喇叭招工，引怪香预约特殊守村，关系红包可改每日任务，精华给在世英雄延寿。在「杂物」可单件或一键出售。");
    const canOperate = state.phase === "DAY" && !actionHintsBlocked(ctx.game);
    if (shop) {
        delete panel.shopPreview;
        if (available < height) {
            const parent = box.parent, scale = available / height;
            box.removeSelf();
            const holder = parent.addChild(new Laya.Sprite()).size(box.width * scale, available);
            holder.name = box.name;
            holder.mouseEnabled = true;
            holder.addChild(box).pos(0, 0).scale(scale, scale);
        }
        if (panel.back) ctx.ui.backButton(box, () => ctx.open(panel.back!, true));
        const tab = panel.tab ?? 0, tabs = spec.shopTabs;
        const inventory = canOperate && tab !== SHOP_DRAW_TAB ? backpackInventory(ctx.game) : undefined;
        const enabled = canOperate && featureUnlocked(state.legacy.bestNight, "shop");
        const purchasable = (product: Product) => enabled && purchaseReady(state, product, inventory);
        const tabWidth = (box.width - 2 * tabs.inset - (SHOP_PAGES.length - 1) * tabs.gap) / SHOP_PAGES.length;
        SHOP_PAGES.forEach((page, i) => {
            const { title, icon } = SHOP_TABS[page];
            const button = ctx.ui.tabButton(box, title, tabs.inset + i * (tabWidth + tabs.gap), tabs.top, tabWidth, tabs.height, tab === i, () => {
                if (tab === i) return;
                panel.tab = i;
                panel.tabFeedback = true;
                ctx.refresh();
            });
            const face = button.getChildByName("buttonFace") as Laya.Sprite;
            const label = face.getChildByName("buttonText") as Laya.Text;
            label.fontSize = tabs.font;
            ctx.ui.buttonIcon(button, icon, tabs.icon);
            if (i === SHOP_DRAW_TAB) button.name = "OpenCardShop";
            if (i === tab && panel.tabFeedback) { replayButtonPress(button); delete panel.tabFeedback; }
            if ((i === SHOP_DRAW_TAB ? enabled && shopDrawReady(state) : i !== tab && SHOP_GROUPS[i].some(purchasable)))
                ctx.ui.actionBadge(button, "ShopTabActionHint", tabs.badge);
        });
        if (tab === SHOP_DRAW_TAB) {
            drawShopCardOffers(ctx, state, panel, box, spec.shopListTop, 26);
            return;
        }
        try { ctx.game.villageItems.shop(); }
        catch { message(ctx, box, "icon_shop", "商城存档暂时无法读取", spec.shopListTop); return; }
        const products = SHOP_GROUPS[tab];
        if (!products.length) {
            const { title, icon } = SHOP_TABS[SHOP_PAGES[tab]];
            message(ctx, box, icon, `暂无上架${title}`, spec.shopListTop);
            return;
        }
        const selection = panel.shopSelection ??= [];
        const chosen = products[selection[tab] ?? 0];
        const stageEnd = drawShopStall(ctx, panel, box, SHOP_PAGES[tab], spec.shopListTop, ITEMS[chosen.id]);
        const { ui } = ctx;
        if (combatPage) {
            const band = box.addChild(new Laya.Sprite()).pos(UI.inset, stageEnd + 20).size(UI.contentWidth, 50);
            band.graphics.drawRoundRect(0, 0, band.width, 50, 22, 22, 22, 22, "#e5e9b6", "#bec07d", 2);
            const note = state.completed < AIRDROP.unlockWaves ? `守住第 ${AIRDROP.unlockWaves} 波后可购买` : "备战时选择  ·  每波限带 1 件";
            rosterText(ctx, band, note, 0, 24, band.width, 25, C.green);
        }
        const { columns, tileWidth, columnStep } = ROSTER_VIEW;
        const tileHeight = combatPage ? 284 : 198, step = tileHeight + 16;
        const listTop = stageEnd + (combatPage ? 80 : 25), footer = height - 199;
        const scroll = panel.shopScroll ??= [];
        const list = new ScrollList(UI.contentWidth + UI.scrollGutter + 4, footer - listTop - 8,
            Math.ceil(products.length / columns) * step - 4, scroll[tab], y => scroll[tab] = y);
        box.addChild(list).pos(UI.inset - 2, listTop);
        products.forEach((product, i) => {
            const { id, ammo, coins } = product, row = Math.floor(i / columns);
            const count = Math.min(columns, products.length - row * columns);
            const left = (list.content.width - tileWidth - (count - 1) * columnStep) / 2;
            const tile = list.content.addChild(new Laya.Sprite()).size(tileWidth, tileHeight)
                .pos(left + i % columns * columnStep, 6 + row * step);
            tile.name = `ShopProduct:${id}`;
            const unlock = battleItemUnlock(id);
            drawShopTile(ctx, tile, ITEMS[id], {
                selected: chosen === product, battle: combatPage, ammo: !!ammo,
                unlock: unlock !== undefined && state.completed < unlock ? unlock : undefined,
                stock: inventory && (inventory[id] ?? 0), remaining: ammo ? ammoRemaining(state, ammo) : 0,
                price: coins, affordable: state.coins >= coins
            });
            ui.bindClick(tile, () => {
                if (ctx.current !== panel || ctx.game.state !== state || chosen === product) return;
                selection[tab] = i;
                ctx.refresh();
            });
        });
        const { id, ammo, coins } = chosen, unlock = battleItemUnlock(id);
        const locked = unlock !== undefined && state.completed < unlock;
        const remaining = ammo ? ammoRemaining(state, ammo) : 0;
        box.graphics.drawLine(UI.inset, footer, box.width - UI.inset, footer, "#cda66b", 2);
        rosterText(ctx, box, shopStatus(state, id) ?? SHOP_EFFECT[id], 34, footer + 41, 380, 28, C.green, "left")
            .name = "ShopProductEffect";
        shopBalance(ctx, box, state.coins, footer + 41);
        const openOffer = (details: boolean) => {
            if (ctx.current === panel && ctx.game.state === state && products[selection[tab] ?? 0] === chosen)
                ctx.open({ type: "itemOffer", id, back: panel, shopDetails: details });
        };
        const y = footer + 83;
        ui.button(box, "详情", UI.inset, y, 194, () => openOffer(true), C.muted, 84);
        const action = locked ? "未解锁" : remaining ? `剩余 ${remaining} 场` : ammo ? `补给 ${AMMO_SUPPLY.pack} 场` : "购买";
        const buy = ui.button(box, action, 244, y, 390, () => openOffer(false), C.gold, 84, !locked && !remaining);
        if (!locked && !remaining) {
            const face = buy.getChildByName("buttonFace") as Laya.Sprite;
            const label = face.getChildByName("buttonText") as Laya.Text;
            label.width = 192;
            face.graphics.drawLine(224, 16, 224, 60, "#aa692d", 2);
            ui.iconValue(face, "icon_coin", String(coins), 229, 14, 148, 52, state.coins >= coins ? C.ink : C.red, 32);
        }
        return;
    }

    const page = panel.backpackPage ?? "items", tabs = spec.bagTabs;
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
    const selected = entries.find(([id]) => id === panel.id);
    const date = ctx.game.taskDate, day = activeDailyTasks(state, date);
    const options: { title: string; note: string; detail: string; use: VillageItemUse }[] = [];
    if (selected?.[0] === INCENSE.id && !state.reservedSpecial) {
        const wave = incenseDay(state);
        for (const special of incenseChoices(state)) {
            const event = SPECIAL_NIGHTS[special];
            options.push({ title: event.name, note: `第 ${wave} 波 · ${event.brief}`,
                detail: `预约第 ${wave} 波\n「${event.name}」`, use: { id: INCENSE.id, special, day: wave } });
        }
    } else if (selected?.[0] === ENVELOPE.id && day) {
        for (const task of favorTargets(day)) {
            const [title] = taskCopy(task);
            options.push({ title, note: `改为再守住 1 波 · 奖励${ITEMS[task.reward].name}`,
                detail: `「${title}」\n改为再守住 1 波，原进度清零`, use: { id: ENVELOPE.id, kind: task.kind, date } });
        }
    }
    const essenceSelected = selected?.[0] === LIANG_ESSENCE.id;
    const recipients = !essenceSelected ? [] : heroes.map(hero => ({
        id: hero.actorId, portrait: hero.portrait, name: hero.name,
        note: `剩 ${state.heroCards!.living[hero.actorId]!.years} 天 · 不限使用次数`
    }));
    const hasTarget = heroes.length > 0;
    const gridStep = spec.bagTile + spec.rowGap, targetStep = spec.target + spec.rowGap;
    const viewport = height - spec.bagListTop - spec.insetBottom;
    // 展开详情时先让出空格所占空间，避免空行把使用按钮挤出屏幕。
    const occupiedRows = Math.ceil(entries.length / columns);
    const expandedRows = options.length ? occupiedRows : Math.max(Math.floor((viewport - spec.detail) / gridStep), occupiedRows);
    const rows = selected ? expandedRows : Math.max(Math.floor((viewport + spec.rowGap) / gridStep), occupiedRows);
    const detailY = rows * gridStep;
    const targetY = detailY + spec.detail + spec.rowGap;
    const targets = recipients.length + options.length;
    const contentHeight = targets ? targetY + targets * targetStep - spec.rowGap
        : selected ? detailY + spec.detail : detailY - spec.rowGap;
    const list = new ScrollList(UI.contentWidth, viewport, contentHeight, panel.scroll, y => panel.scroll = y);
    list.pos(UI.inset + (contentHeight <= viewport ? UI.scrollGutter / 2 : 0), spec.bagListTop); box.addChild(list);
    for (let index = 0; index < rows * columns; index++) {
        const entry = entries[index];
        const tile = drawBagSlot(ctx, list.content, index % columns, Math.floor(index / columns) * gridStep, entry, false, selected?.[0]);
        if (!entry) continue;
        const [id] = entry, { enabled } = backpackAction(state, id, hasTarget, date);
        ctx.ui.bindClick(tile, () => {
            if (ctx.current !== panel || panel.id === id) return;
            panel.id = id;
            // 选择道具时把可选项滚入视口，不用先收起背包再定位。
            const count = !enabled ? 0 : id === LIANG_ESSENCE.id ? 1 : id === INCENSE.id ? incenseChoices(state).length :
                id === ENVELOPE.id && day ? favorTargets(day).length : 0;
            const gridRows = count && (id === INCENSE.id || id === ENVELOPE.id) ? occupiedRows : Math.max(Math.floor((viewport - spec.detail) / gridStep), occupiedRows);
            const visibleEnd = gridRows * gridStep + spec.detail + Math.min(count * targetStep, Math.max(0, viewport - spec.detail));
            panel.scroll = Math.max(panel.scroll ?? 0, visibleEnd - viewport);
            ctx.refresh();
        });
        if (canOperate && enabled && selected?.[0] !== id) ctx.ui.cellActionBadge(tile, "BackpackUseHint");
    }
    if (!selected) return;
    const [id] = selected, item = itemDefinition(id);
    const { repair, reason, enabled } = backpackAction(state, id, hasTarget, date);
    const detail = list.content.addChild(new Laya.Sprite()).pos(0, detailY).size(width, spec.detail);
    detail.name = `BackpackDetail:${id}`;
    ctx.art.panel(detail, "panel_card", width, spec.detail);
    const directUse = repair || id === HORN.id || id === HANDA_NIGHT.id;
    const copyWidth = directUse ? width - 172 : width - 36;
    ctx.ui.label(detail, item?.name ?? "待识别道具", 18, 11, copyWidth, 30, C.ink, true, 40);
    const description = id === HANDA_NIGHT.id && reason ? "韩达出战时会变身。" : item?.description ?? "库存已保留";
    const copy = ctx.ui.label(detail, description, 18, 51, copyWidth, 24, C.muted, false, reason ? 44 : 66);
    copy.wordWrap = true; copy.overflow = Laya.Text.SHRINK;
    if (reason) {
        const note = ctx.ui.label(detail, reason, 18, 96, copyWidth, 23, C.muted, false, 26);
        note.wordWrap = false; note.overflow = Laya.Text.SHRINK;
    }
    if (directUse && item) {
        ctx.ui.button(detail, "使用", width - 139, 36, 122, () => {
            if (ctx.current !== panel) return;
            if (id === HORN.id || id === HANDA_NIGHT.id) {
                ctx.confirmSpend({ title: item.name, actionText: id === HORN.id ? "确认招工" : "确认使用",
                    material: { image: item.icon, count: 1, name: item.name },
                    benefit: id === HANDA_NIGHT.id ? "下次守村变为夜晚" : "劳动力 +1",
                    detail: id === HANDA_NIGHT.id ? "韩达出战时变身" : `占用 1 张空床\n新村民可劳作 ${RULE.adultNights} 夜` },
                    () => { if (ctx.current === panel) ctx.game.useVillageItem({ id }); });
                return;
            }
            const quote = gateRepairQuote(state);
            ctx.confirmSpend({ title: item.name, actionText: "确认使用", benefit: "城门耐久", icon: "gate_stone_closed",
                material: { image: item.icon, count: 1, name: item.name },
                detail: `${amount(state.gate)} → ${amount(Math.min(quote.maximum, state.gate + quote.perRepair))}` },
                () => {
                    if (ctx.current !== panel) return;
                    ctx.game.useGateKit();
                });
        }, C.gold, 62, canOperate && enabled);
        if (canOperate && enabled) ctx.ui.cellActionBadge(detail, "BackpackUseHint");
    }
    options.forEach(({ title, note, detail, use }, index) => {
        const row = list.content.addChild(new Laya.Sprite()).pos(0, targetY + index * targetStep).size(width, spec.target);
        row.name = `VillageChoice:${id}:${index}`;
        ctx.art.panel(row, "panel_card", width, spec.target);
        const heading = ctx.ui.label(row, title, 20, 13, width - 192, 29, C.ink, true, 40);
        const info = ctx.ui.label(row, note, 20, 57, width - 192, 23, C.muted, false, 39);
        for (const label of [heading, info]) { label.wordWrap = false; label.overflow = Laya.Text.SHRINK; }
        ctx.ui.button(row, use.id === INCENSE.id ? "预约" : "改条件", width - 146, 25, 122, () => {
            if (ctx.current !== panel) return;
            ctx.confirmSpend({ title: ITEMS[use.id].name, actionText: "确认使用", benefit: use.id === INCENSE.id ? "预约特殊守村" : "更改任务条件",
                material: { image: ITEMS[use.id].icon, count: 1, name: ITEMS[use.id].name }, detail },
                () => { if (ctx.current === panel) ctx.game.useVillageItem(use); });
        }, C.gold, 62, canOperate && enabled);
    });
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
    if (panel.type === "itemOffer") {
        const offer = SHOP_PRODUCTS.find(product => product.id === panel.id);
        if (!offer) return;
        const item = ITEMS[offer.id];
        const remaining = offer.ammo ? ammoRemaining(state, offer.ammo) : 0;
        const help = offer.lore ? `村中传闻\n${offer.lore}` : undefined;
        if (remaining || panel.shopDetails) {
            const box = ctx.modal(item.name, "", true, { width: UI.panelWidth, height: 648 }, help);
            ctx.ui.backButton(box, back);
            const display = new Laya.Sprite();
            display.pos(UI.inset, 116); box.addChild(display);
            ctx.art.panel(display, "panel_card", UI.contentWidth, 267);
            display.graphics.drawEllipse(UI.contentWidth / 2, 133, 119, 109, "#ffe3ce", null, 0);
            ctx.ui.image(display, item.icon, (UI.contentWidth - 220) / 2, 23, 220);
            const detail = offer.ammo ? `${item.description}\n同种弹药全村共享，每场首次开火扣 1 场。`
                : offer.id === INCENSE.id && state.reservedSpecial ? `${item.description}排入后可再次预约。`
                : battleItemUnlock(offer.id) !== undefined ? `${item.description}\n每波限带 1 件，备战时选择。` : item.description;
            const copy = ctx.ui.label(box, detail, UI.inset, 393, UI.contentWidth, 26, C.ink, true, 148);
            copy.align = "center"; copy.valign = "middle"; copy.overflow = Laya.Text.SHRINK;
            const balance = box.addChild(new Laya.Sprite()).size(350, 56).pos((box.width - 350) / 2, 556);
            ctx.art.panel(balance, "panel_card", balance.width, balance.height);
            const unlock = battleItemUnlock(offer.id);
            const status = remaining ? `剩余 ${remaining} 场` : unlock !== undefined && state.completed < unlock
                ? `守住第 ${unlock} 波后可购买` : shopStatus(state, offer.id);
            if (status) rosterText(ctx, balance, status, 10, 28, balance.width - 20, 25, C.green);
            else ctx.ui.iconValue(balance, "icon_coin", String(offer.coins), 0, 0, balance.width, 56, C.timber, 30);
            return;
        }
        const affordable = state.coins >= offer.coins;
        let canBuy = false;
        if (canOperate && featureUnlocked(state.legacy.bestNight, "shop") && affordable) {
            try {
                ctx.game.villageItems.shop();
                canBuy = purchaseReady(state, offer, offer.ammo ? undefined : backpackInventory(ctx.game));
            } catch { /* 交易暂不可用，商城列表保留具体的读取错误。 */ }
        }
        const notice = canBuy || !affordable ? undefined : !canOperate ? "备战时可购买" : "暂不可购买";
        const { box, benefit, footer } = confirmLayout(ctx, state, item.name, offer.coins, { shop: true, help, notice });
        ctx.ui.backButton(box, back);
        const copy = offer.ammo
            ? { heading: `补给 ${AMMO_SUPPLY.pack} 场`, detail: "同种弹药全村共享\n每场首次开火扣 1 场" }
            : PURCHASE_COPY[offer.id] ?? { heading: "获得 1 件", detail: item.description };
        confirmBenefit(ctx, benefit, copy.heading, copy.detail, item.icon);
        ctx.ui.centerButton(box, offer.ammo ? "确认补给" : "确认购买", footer, () => {
            if (ctx.current === panel) ctx.game.buyItem(offer.id);
        }, C.gold, canBuy, 310, UI.action.pairHeight);
        return;
    }
    const canUseEssence = canOperate && !!backpackInventory(ctx.game)?.[LIANG_ESSENCE.id];
    const hero = heroEssenceTargets(state).find(entry => entry.actorId === panel.id);
    const essence = ITEMS[LIANG_ESSENCE.id];
    const { box, benefit, footer } = confirmLayout(ctx, state, "使用精华", { image: essence.icon, count: 1, name: essence.name });
    if (hero) confirmBenefit(ctx, benefit, hero.name, `随机延长寿命 ${LIANG_ESSENCE.minNights}–${LIANG_ESSENCE.maxNights} 天`, hero.portrait);
    else confirmLine(ctx, benefit, "这位英雄当前无法使用精华", 14, 99, benefit.width - 28, 25, C.red);
    ctx.ui.button(box, "取消", 69, footer, 170, back, C.muted, UI.action.pairHeight);
    const recipientId = hero?.actorId;
    const confirm = ctx.ui.button(box, "确认使用", 263, footer, 254,
        () => { if (recipientId && ctx.current === panel) ctx.game.useEssence(recipientId); }, C.gold, UI.action.pairHeight, !!recipientId && canUseEssence);
    if (recipientId && canUseEssence) ctx.ui.actionBadge(confirm, "EssenceConfirmHint");
}
