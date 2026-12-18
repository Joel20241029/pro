import { AIRDROP } from "../../config/AirdropConfig";
import { reserveHeroes } from "../../game/HeroTeam";
import { XUCHAO_CALL, battleItemUnlock, ITEMS, PAGER, PERMIT, REWIND } from "../../config/ShopConfig";
import type { BattleItemId } from "../../config/ShopConfig";
import { ScrollList } from "../ScrollList";
import { C, UI } from "../UiTheme";
import { amount } from "../ViewText";
import type { Panel, PanelContext } from "./PanelContext";
import { residentCardText } from "./PanelCards";

/** 守村准备的子页，路由和夜间标题共用。候选、筛选和滚动都随本次打开结束。 */
export const BATTLE_ITEM_PICKER = "battleItemPicker";

/** 只定义备战卡片上的短文案。名称、图标、价格、开放波次和效果数值来自现有道具配置。 */
const CARDS = [
    { ...PAGER, label: "BP 机", summary: "加叫一次金伞", usage: "点竹匾呼叫金伞，落地前点宝箱。",
        effect: `强化 ${AIRDROP.frenzy.seconds} 秒，漏接也消耗。` },
    { ...REWIND, label: "旧磁带", summary: "让怪物沿路倒退", usage: "点竹匾，让场上的怪物沿路倒退。",
        effect: `小怪退 ${REWIND.ordinary * 100}%，首领和巨型怪退 ${REWIND.boss * 100}%。` },
    { ...PERMIT, label: "特批条", summary: "可同时放两招", usage: "战技生效时点竹匾，再放另一招。",
        effect: "两招独立计时，第二招成功才消耗。" },
    { ...XUCHAO_CALL, label: "徐超的召唤", summary: "空投一名候补英雄", usage: "点箱即落地，不点自动开箱。",
        effect: `落地后支援 ${XUCHAO_CALL.seconds} 秒` }
] as const;

/** 同一份可带条件供首页计数、失效清理、筛选和确认按钮使用，开战仍由 GameSession 校验。 */
export function battleItemOptions(completed: number, inventory: Partial<Record<BattleItemId, number>>, hasHero: boolean, pairReady: boolean) {
    return CARDS.filter(card => completed >= battleItemUnlock(card.id)).map(card => {
        const stock = inventory[card.id] ?? 0;
        const reason = card.id === PAGER.id && !hasHero ? "需先选择出战英雄" :
            card.id === PERMIT.id && !pairReady ? "需先装配两种不同的战技" : "";
        return { ...card, ...ITEMS[card.id], stock, reason, ready: stock > 0 && !reason };
    });
}
type Choice = ReturnType<typeof battleItemOptions>[number];

/** 定稿为最多三行、每行四格，超过一屏才露出筛选条。筛选不改变列数和面板高度。 */
const GRID = { wideColumns: 3, columns: 4, rows: 3, gap: 11, large: 200, medium: 166, small: 138, detailHeight: 172 } as const;

/** 道具图、名称、库存各占一条固定水平带。左右角标不参与下方文字的排布。 */
function drawTile(ctx: PanelContext, row: Laya.Sprite, item: Choice, x: number, width: number, height: number,
    selected: boolean, carried: boolean, select: () => void) {
    const large = height === GRID.large, compact = height === GRID.small;
    const button = ctx.ui.button(row, "", x, 0, width, select, C.green, height, true, selected ? "panel_card_fern" : true);
    button.name = `BattleItem:${item.id}`;
    const face = button.getChildByName("buttonFace") as Laya.Sprite;
    const size = compact ? 78 : 92, imageY = compact ? 15 : large ? 22 : 23;
    const image = ctx.ui.image(face, item.icon, (width - size) / 2, imageY, size);
    if (!item.stock) image.alpha = .65;
    residentCardText(ctx, face, item.label, 4, imageY + size + 2, width - 8, 35, compact ? 24 : 27,
        item.stock ? C.ink : C.muted, true).align = "center";
    const held = item.stock ? `持有 ${amount(item.stock)} 件` : "暂无库存";
    if (large) residentCardText(ctx, face, held, 6, 153, width - 12, 34, 23, item.stock ? C.green : C.muted).align = "center";
    if (selected) {
        const mark = face.addChild(new Laya.Sprite()).pos(23, 23);
        mark.graphics.drawCircle(0, 0, 17, C.green, C.lightEdge, 2);
        mark.graphics.drawLines(0, 0, [-9, 0, -3, 7, 9, -8], C.lightEdge, 4);
    }
    if (!large || carried) {
        const tag = !item.stock ? "未持有" : item.reason ? "受限" : carried ? "已带" : `×${amount(item.stock)}`;
        const badge = face.addChild(new Laya.Sprite());
        const value = residentCardText(ctx, badge, tag, 0, 0, width - 52, 30, 21, C.lightEdge, true);
        value.fontSize = 21; value.align = "center";
        value.width = Math.min(width - 52, Math.max(42, Math.ceil(value.textWidth) + 16));
        badge.pos(width - value.width - 6, 6);
        badge.graphics.drawRoundRect(0, 0, value.width, 30, 15, 15, 15, 15, !item.stock ? C.muted : item.reason ? C.timber : C.dayRibbon, C.cream, 2);
    }
}

export function drawBattleItemPicker(ctx: PanelContext, panel: Panel, available: number, choices: Choice[], canOperate: boolean) {
    const back = panel.back!, carried = back.battleItem;
    const count = choices.length, wide = count <= GRID.wideColumns * 2, filters = count > GRID.columns * GRID.rows;
    const columns = wide ? GRID.wideColumns : GRID.columns, gap = GRID.gap;
    const tile = count <= GRID.wideColumns ? GRID.large : wide ? GRID.medium : GRID.small, step = tile + gap;
    const usable = choices.filter(item => item.ready);
    const only = filters && panel.onlyAvailable;
    const priority = (item: Choice) => item.id === carried ? 0 : item.ready ? 1 : item.stock ? 2 : 3;
    const items = (only ? usable : choices).slice().sort((a, b) => priority(a) - priority(b));
    const selected = items.find(item => item.id === panel.preview) ?? items[0];
    panel.preview = selected?.id;

    const width = UI.contentWidth, left = UI.inset;
    const top = filters ? 194 : 174, infoHeight = filters ? 54 : 18;
    const fixed = top + infoHeight + GRID.detailHeight + 20 + UI.action.pairHeight + UI.action.bottom;
    const rows = Math.ceil(items.length / columns), full = Math.max(0, rows * step - gap);
    const target = Math.max(1, Math.min(GRID.rows, Math.ceil(count / columns))) * step - gap;
    const height = Math.min(fixed + target, available - UI.action.bottom);
    const viewport = Math.max(tile, height - fixed);
    const footer = height - UI.action.bottom - UI.action.pairHeight;
    const box = ctx.modal("选择战斗道具", "", false, { width: UI.panelWidth, height });
    ctx.ui.backButton(box, () => ctx.open(back, true));
    // 极短窗口至少要看全一排卡片。只缩放标题与操作行之间的内容，保持两端操作热区。
    const header = 100, scale = (footer - header) / (footer - header + fixed + viewport - height);
    const body = box.addChild(new Laya.Sprite()).pos(left + width * (1 - scale) / 2, header * (1 - scale));
    body.scale(scale, scale);
    const filter = (availableOnly: boolean) => {
        if (ctx.current !== panel || !!only === availableOnly) return;
        panel.onlyAvailable = availableOnly;
        panel.scroll = 0;
        ctx.refresh();
    };
    if (filters) {
        const half = (width - gap) / 2;
        ctx.ui.button(body, `全部 ${count}`, 0, 114, half, () => filter(false), only ? C.muted : C.green, 62);
        ctx.ui.button(body, `可带 ${usable.length}`, width - half, 114, half, () => filter(true), only ? C.green : C.muted, 62);
    } else {
        residentCardText(ctx, body, "每波限带 1 件", 4, 113, 266, 46, 27, C.ink, true);
        residentCardText(ctx, body, "点击道具查看效果", 279, 113, width - 283, 46, 25, C.muted).align = "right";
    }
    const infoTop = top + viewport;
    if (!count) {
        residentCardText(ctx, body, "背包读取失败", 0, top, width, viewport, 28, C.red, true).align = "center";
    } else if (!items.length) {
        const mid = top + viewport / 2;
        const shift = viewport < 230 ? -32 : 0;
        if (!shift) ctx.ui.image(body, "icon_backpack", (width - 84) / 2, mid - 112, 84);
        residentCardText(ctx, body, "没有符合条件的道具", 0, mid - 23 + shift, width, 44, 27, C.muted).align = "center";
        ctx.ui.button(body, "查看全部", (width - 184) / 2, mid + 35 + shift, 184, () => filter(false), C.green, 58);
        residentCardText(ctx, body, "0 件符合条件", 6, infoTop, width - 12, infoHeight, 23, C.muted);
    } else {
        const selectedTop = Math.floor(items.indexOf(selected) / columns) * step;
        const progress = filters && residentCardText(ctx, body, "", 6, infoTop, 392, infoHeight, 23, C.muted);
        const locate = filters && residentCardText(ctx, body, "定位所选", width - 174, infoTop, 168, infoHeight, 23, C.green, true);
        const gridWidth = width - (filters || full > viewport ? UI.scrollGutter : 0);
        const list = new ScrollList(gridWidth + UI.scrollGutter, viewport, full, panel.scroll, offset => {
            panel.scroll = offset;
            if (!filters) return;
            const first = Math.floor(offset / step) * columns;
            const end = Math.min(items.length, Math.ceil((offset + viewport) / step) * columns);
            progress.text = (full > viewport ? `${first + 1}–${end} / ${items.length} 件` : `共 ${items.length} 件`) + "  ·  限带 1 件";
            locate.visible = selectedTop + tile <= offset || selectedTop >= offset + viewport;
        });
        list.pos(0, top); body.addChild(list);
        if (locate) {
            locate.align = "right";
            ctx.ui.bindClick(locate, () => list.revealRow(selectedTop, tile));
        }
        const cellWidth = (gridWidth - (columns - 1) * gap) / columns;
        list.setVirtualRows(rows, step, (rowIndex, row) => {
            const begin = rowIndex * columns;
            const inset = count < columns ? (columns - count) * (cellWidth + gap) / 2 : 0;
            items.slice(begin, begin + columns).forEach((item, col) => {
                drawTile(ctx, row, item, inset + col * (cellWidth + gap), cellWidth, tile, item === selected, item.id === carried, () => {
                    if (ctx.current !== panel || panel.preview === item.id) return;
                    panel.preview = item.id;
                    ctx.refresh();
                });
            });
        });
    }

    const detail = body.addChild(new Laya.Sprite()).pos(0, infoTop + infoHeight);
    ctx.art.panel(detail, "panel_card", width, GRID.detailHeight);
    ctx.ui.image(detail, selected ? selected.icon : "icon_backpack", 19, 42, 91);
    const textX = 130, right = width - 21, textWidth = right - textX;
    if (selected) {
        residentCardText(ctx, detail, selected.name, textX, 19, textWidth - 144, 41, 29, C.ink, true);
        if (selected.stock) {
            const stock = residentCardText(ctx, detail, `持有 ${amount(selected.stock)} 件`, right - 140, 19, 140, 41, 22, C.green, true);
            stock.align = "right"; stock.fontSize = 22;
        } else ctx.ui.iconValue(detail, "icon_coin", String(selected.coins), right - 140, 19, 140, 41, C.timber, 25, "right");
        residentCardText(ctx, detail, selected.usage, textX, 67, textWidth, 36, 24);
        const reserves = selected.id === XUCHAO_CALL.id ? reserveHeroes(ctx.game.state!).length : undefined;
        const description = reserves === undefined ? selected.reason || selected.effect :
            reserves ? `候补 ${reserves} 人 · ${selected.effect}` : "英雄不足，呼叫失败不扣道具";
        residentCardText(ctx, detail, description, textX, 103, textWidth, 36, 24, selected.reason || reserves === 0 ? C.red : C.green, true);
    } else {
        residentCardText(ctx, detail, "暂无选择", textX, 34, textWidth, 44, 29, C.ink, true);
        residentCardText(ctx, detail, count ? "可以查看全部，或不带道具出战。" : "背包读取失败", textX, 86, textWidth, 40, 24, C.muted);
    }

    const buy = selected && !selected.stock;
    ctx.ui.button(box, "不携带", left + 10, footer, 223, () => {
        if (ctx.current !== panel) return;
        delete back.battleItem;
        ctx.open(back, true);
    }, C.muted, UI.action.pairHeight, canOperate);
    ctx.ui.button(box, buy ? "去购买" : selected?.reason ? "条件不足" : "确认携带", left + 257, footer, width - 267, () => {
        if (ctx.current !== panel || !selected || panel.preview !== selected.id) return;
        if (buy) return ctx.open({ type: "itemOffer", id: selected.id, back: panel });
        back.battleItem = selected.id;
        ctx.open(back, true);
    }, C.gold, UI.action.pairHeight, canOperate && !!selected && (buy || selected.ready));
}
