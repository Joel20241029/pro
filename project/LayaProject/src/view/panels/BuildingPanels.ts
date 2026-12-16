import type { GamePanels } from "../GamePanels";
import { nightPace } from "../../config/RuleConfig";
import { isPaidAmmo, STARTER_AMMO, TOWER_AMMO, TOWER_BUILD_COINS } from "../../config/DefenseConfig";
import { ammoRemaining } from "../../game/AmmoSupply";
import { towerStats } from "../../game/TowerStats";
import { GameState, ownsTowerAmmo } from "../../game/GameState";
import { TowerKind } from "../../game/GameConfig";
import { gateCapacity, gateRepairQuote, repairCost, residentialCost, upgradeCost, upgradeUnavailableReason } from "../../game/Growth";
import { C, UI } from "../UiTheme";
import { HUD } from "../config/HudConfig";
import { ScrollList } from "../ScrollList";
import { Panel, PanelContext } from "./PanelContext";
import { amount, growthPreview } from "../ViewText";
import { actionHintsBlocked, constructionHints, towerActionHints, towerAmmoActionHints } from "../ActionHints";

/** 弹药单列卡片承载大图和操作，比较区独立于列表滚动。单位为逻辑像素。 */
const AMMO_LAYOUT = { top: 116, row: 174, step: 186, listMax: 368, gap: 14, compare: 190, safeMargin: 32 } as const;

export function houseExpansionSpend(s: GameState) {
    return {
        title: "增建民居", actionText: "确认增建",
        detail: "住房 +1",
        coins: residentialCost(s.houses).coins, showBadge: true
    };
}

/** 地图和准备页共用同一份修门报价。提交仍由村庄命令按当前耐久重新校验。 */
export function confirmGateRepair(ctx: PanelContext, s: GameState, full: boolean) {
    const repair = gateRepairQuote(s);
    const restored = full ? repair.maximum : Math.min(repair.maximum, s.gate + repair.perRepair);
    ctx.confirmSpend({
        title: full ? "修满城门" : "修复城门", actionText: full ? "确认修满" : "确认修复",
        detail: `耐久 ${growthPreview(s.gate, restored)}`,
        coins: full ? repair.fullCost : repairCost(s), showBadge: true
    }, () => ctx.send({ type: "REPAIR", full }));
}

/** 只占窗顶到门脊之间的一小块。点空白由遮罩收起，费用确认取消后回到同一座门。 */
export function drawGateActions(ctx: GamePanels, s: GameState, p: Panel) {
    const repair = gateRepairQuote(s), cost = upgradeCost("GATE", s.gateLevel);
    const ready = constructionHints(s, actionHintsBlocked(ctx.game));
    const options = [{
        label: "加固", price: cost.coins, enabled: ready.GATE,
        action: () => ctx.confirmSpend({
            title: "升级城门", actionText: "确认升级", coins: cost.coins, showBadge: true,
            detail: `耐久上限 ${growthPreview(repair.maximum, gateCapacity({ ...s, gateLevel: s.gateLevel + 1 }))}`
        }, () => ctx.send({ type: "BUILD", kind: "GATE" }))
    }];
    if (repair.count) options.push({
        label: repair.count > 1 ? "修一次" : "修复", price: repairCost(s), enabled: ready.REPAIR,
        action: () => confirmGateRepair(ctx, s, false)
    });
    if (repair.count > 1) options.push({
        label: "修满", price: repair.fullCost, enabled: ready.REPAIR && s.coins >= repair.fullCost,
        action: () => confirmGateRepair(ctx, s, true)
    });

    const width = options.length === 3 ? 466 : 388, middle = width / 2;
    const tag = ctx.overlay.addChild(new Laya.Sprite()).size(width, 159);
    tag.name = "GateActions";
    tag.graphics.drawPoly(middle, 156, [-18, -2, 0, 15, 18, -2], "#825632", "#825632", 2);
    tag.graphics.drawRoundRect(0, 0, width, 159, 24, 24, 24, 24, "#fff1c9", "#825632", 4);
    tag.graphics.drawPoly(middle, 151, [-18, 0, 0, 15, 18, 0], "#fff1c9");
    const title = ctx.ui.label(tag, `城门 · ${amount(s.gateLevel)} 级`, 20, 7, middle - 28, 27, C.ink, true, 43);
    const hp = ctx.ui.label(tag, `耐久  ${amount(s.gate, true)}/${amount(repair.maximum, true)}`, middle - 4, 7,
        middle - 16, 27, s.gate / repair.maximum < HUD.gate.dangerRatio ? C.red : C.ink, true, 43);
    hp.align = "right";
    for (const text of [title, hp]) { text.wordWrap = false; text.overflow = Laya.Text.SHRINK; }
    const step = Math.min(180, (width - 22) / options.length);
    options.forEach(({ label, price, enabled, action }, i) => {
        const x = middle + step * (i - options.length / 2) + 5;
        ctx.ui.button(tag, label, x, 55, step - 10, () => {
            if (ctx.current === p) action();
        }, i ? C.green : C.gold, 54, enabled);
        ctx.ui.iconValue(tag, "icon_coin", String(price), x, 113, step - 10, 36, price > s.coins ? C.red : C.ink, 23);
    });
}

export function drawBuildingPanel(ctx: PanelContext, s: GameState, p: Panel, availableHeight: number) {
    const day = s.phase === "DAY";
    const blocked = actionHintsBlocked(ctx.game);
    if (p.type === "towerConfirm") {
        const index = p.index!, change = p.towerChange!, tower = s.towers[index];
        const { from, level, to } = change;
        const verb = to ? "建造" : "升级";
        const kind = to ?? from!;
        const cost = to ? { coins: TOWER_BUILD_COINS } : upgradeCost("TOWER", level);
        const reason = !tower || tower.kind !== from || tower.level !== level ? "塔位状态已变化，请返回重选"
            : upgradeUnavailableReason(s, cost);
        // 空塔位已显示初始弹药；升级确认留一行给本次伤害变化。
        const footer = to ? 248 : 290;
        const box = ctx.modal(to ? "建造石炮塔" : "升级塔身", "", false, { width: 586, height: footer + UI.action.pairHeight + UI.action.bottom });
        const description = `第 ${index + 1} 塔位${to ? "" : ` · ${amount(level)} → ${amount(level + 1)} 级`}`;
        const details = ctx.ui.label(box, description, 34, 110, 518, 30, C.cream, true, 44);
        details.align = "center";
        if (!to) {
            const current = towerStats(s, kind, level), next = towerStats(s, kind, level + 1);
            ctx.ui.label(box, `单发伤害 ${growthPreview(Math.floor(current.damage), Math.floor(next.damage))}`,
                34, 156, 518, 26, C.green, true, 40).align = "center";
        }
        if (cost.coins) ctx.ui.coinCost(box, s, cost, 101, footer - 86, 384, 50);
        if (reason) ctx.ui.costReason(box, reason, 34, footer - 36, 518, 32, 23);
        ctx.ui.button(box, "取消", 69, footer, 170, () => ctx.open(p.back!, true), C.muted, UI.action.pairHeight);
        const canConfirm = day && !blocked && !reason && !change.submitted;
        const confirm = ctx.ui.button(box, `确认${verb}`, 263, footer, 254, () => {
            if (change.submitted || ctx.game.saves.pending || reason) return;
            change.submitted = true;
            ctx.send(to ? { type: "TOWER", index, kind: to } : { type: "UPGRADE", index });
        }, C.gold, UI.action.pairHeight, canConfirm);
        if (canConfirm) ctx.ui.actionBadge(confirm, "TowerConfirmActionHint");
        return;
    }
    const index = p.index!, state = ctx.game.battle?.base ?? s, tower = state.towers[index];
    const equipped = tower.kind;
    const card = (box: Laya.Sprite, y: number, height: number) => {
        const node = new Laya.Sprite().size(UI.contentWidth, height); node.pos(UI.inset, y);
        ctx.art.panel(node, "panel_card", UI.contentWidth, height); box.addChild(node);
        return node;
    };
    if (p.type === "tower") {
        const hints = towerActionHints(state, index, blocked);
        const box = ctx.modal(equipped ? "石炮塔" : "空塔位", "", true,
            { width: UI.panelWidth, height: equipped ? 603 : 480 }, "建成后自动攻击射程内的敌人。升级塔身提高该塔伤害。备战时可换装拥有的弹药。同种弹药等级全村共享。");
        if (p.back) ctx.ui.backButton(box, () => ctx.open(p.back!, true));
        const profile = card(box, 115, equipped ? 157 : 250);
        ctx.ui.image(profile, "cannon_portrait", 18, 10, equipped ? 133 : 222);
        const profileTextX = equipped ? 178 : 258;
        ctx.ui.label(profile, `第 ${index + 1} 塔位`, profileTextX, 20, 310, 24, C.muted, false, 39);
        ctx.ui.label(profile, equipped ? `${amount(tower.level)} 级` : "建造石炮塔", profileTextX, 66, 318, 38, C.ink, true, 64);
        if (!equipped) {
            ctx.ui.label(profile, "初始弹药 · 樱桃弹", 258, 133, 310, 26, C.ink, false, 46);
            ctx.ui.coinCost(profile, s, { coins: TOWER_BUILD_COINS }, 257, 185, 200, 48);
            const button = ctx.ui.centerButton(box, "建造石炮塔", 382, () => ctx.open({ type: "towerConfirm", index, back: p,
                towerChange: { from: null, level: tower.level, to: STARTER_AMMO[0] } }), C.gold, hints.build, UI.action.width, 68);
            if (hints.build) ctx.ui.actionBadge(button, "TowerBuildActionHint");
            return;
        }
        const ammo = TOWER_AMMO[equipped];
        const ammoRow = card(box, 283, 76);
        ctx.ui.image(ammoRow, ammo.icon, 17, 10, 56);
        const showSupply = isPaidAmmo(equipped) && (day || s.night?.ammoSpent !== undefined);
        ctx.ui.label(ammoRow, `${ammo.name} · ${state.ammoLevels[equipped]} 级`, 91, showSupply ? 5 : 10, 320, 29, C.ink, true, showSupply ? 37 : 56);
        if (showSupply) {
            const remaining = ammoRemaining(s, equipped);
            const supply = remaining ? `剩余 ${remaining} 场` : day ? "已用完" : "本场仍可用";
            ctx.ui.label(ammoRow, supply, 91, 42, 320, 23, remaining || !day ? C.green : C.red, true, 27);
        }
        ctx.ui.button(ammoRow, day ? "换弹" : "查看弹药", 421, 12, 143,
            () => ctx.open({ type: "towerAmmo", index, id: equipped, back: p }), C.muted, 52);
        if (hints.ammo) ctx.ui.cellActionBadge(ammoRow, "TowerAmmoActionHint");
        const stats = towerStats(state, equipped, tower.level), combat = card(box, 370, 115);
        const entries = [["单发伤害", Math.floor(stats.damage)], ["每秒攻击", (nightPace(state.night) / stats.interval).toFixed(2)], ["射程", Math.round(stats.range)]];
        const inset = UI.frameText.compactX, columnWidth = (combat.width - 2 * inset) / entries.length;
        entries.forEach(([name, value], i) => {
            const x = inset + i * columnWidth;
            ctx.ui.label(combat, String(name), x, 12, columnWidth, 25, C.muted, false, 38).align = "center";
            const number = ctx.ui.label(combat, String(value), x, 51, columnWidth, 33, C.green, true, 48);
            number.align = "center"; number.wordWrap = false; number.overflow = Laya.Text.SHRINK;
        });
        const upgrade = ctx.ui.centerButton(box, "升级塔身", 507, () => ctx.open({ type: "towerConfirm", index, back: p,
            towerChange: { from: equipped, level: tower.level } }), C.gold, day && !blocked, 290, 66);
        if (hints.upgrade) ctx.ui.actionBadge(upgrade, "TowerUpgradeActionHint");
        return;
    }
    const selected = p.id as TowerKind, ammo = TOWER_AMMO[selected], level = state.ammoLevels[selected];
    const selectedHints = towerAmmoActionHints(state, selected, blocked);
    if (p.type === "ammoUpgrade") {
        const cost = upgradeCost("AMMO", level);
        const current = towerStats(state, selected, tower.level).damage;
        const upgraded = { ...state, ammoLevels: { ...state.ammoLevels, [selected]: level + 1 } };
        const next = towerStats(upgraded, selected, tower.level).damage;
        const before = Math.floor(current), after = Math.floor(next), gain = after - before;
        const footer = gain ? 301 : 334;
        const box = ctx.modal("升级弹药", "", false, { width: UI.panelWidth, height: footer + 99 });
        ctx.ui.label(box, `${ammo.name}  ${level} → ${level + 1} 级`, UI.inset, 108, UI.contentWidth, 32, C.ink, true, 44).align = "center";
        ctx.ui.label(box, "全村使用此弹药的塔同步提升", UI.inset, 151, UI.contentWidth, 25, C.muted, false, 33).align = "center";
        ctx.ui.label(box, `本塔单发伤害  ${amount(before)} → ${amount(after)}${gain ? `（+${amount(gain)}）` : ""}`,
            UI.inset, 185, UI.contentWidth, 29, gain ? C.green : C.ink, true, 38).align = "center";
        if (!gain) ctx.ui.label(box, `取整前伤害 +${Number((next - current).toFixed(2))}`,
            UI.inset, 224, UI.contentWidth, 24, C.muted, false, 30).align = "center";
        ctx.ui.iconValue(box, "icon_coin", amount(cost.coins, true), UI.inset, footer - 77, UI.contentWidth, 38,
            s.coins < cost.coins ? C.red : C.timber, 27);
        const reason = upgradeUnavailableReason(s, cost);
        if (reason) ctx.ui.costReason(box, reason, UI.inset, footer - 35, UI.contentWidth, 32, 23);
        ctx.ui.button(box, "取消", 91, footer, 191, () => ctx.open(p.back!, true), C.muted, 60);
        const confirm = ctx.ui.button(box, "确认升级", 328, footer, 242, () => {
            if (ctx.current !== p || ctx.game.saves.pending) return;
            p.pendingChoice = { accepted: next => next.ammoLevels[selected] === level + 1, back: p.back! };
            ctx.send({ type: "UPGRADE_AMMO", kind: selected, level });
        }, C.gold, 60, selectedHints.upgrade);
        if (selectedHints.upgrade) ctx.ui.actionBadge(confirm, "AmmoConfirmActionHint");
        return;
    }
    const kinds = (Object.keys(TOWER_AMMO) as TowerKind[]).filter(kind => ownsTowerAmmo(state, kind));
    const layout = AMMO_LAYOUT;
    const rowWidth = UI.contentWidth - UI.scrollGutter;
    const showSlow = selected === "SLOW" || equipped === "SLOW";
    const comparing = selected !== equipped;
    const fullListHeight = kinds.length * layout.step - (layout.step - layout.row);
    const fixedHeight = layout.top + UI.action.bottom;
    const previewHeight = layout.compare + layout.gap;
    // 为最长的换装预览预留相同视口，选中另一弹种或取消升级时列表位置不跳动。
    const listHeight = Math.min(fullListHeight, layout.listMax, Math.max(layout.row, availableHeight - fixedHeight - previewHeight - layout.safeMargin));
    const box = ctx.modal("选择弹药", "", true,
        { width: UI.panelWidth, height: listHeight + fixedHeight + (comparing ? previewHeight : 0) });
    if (p.back) ctx.ui.backButton(box, () => ctx.open(p.back!, true));
    const inventory = new ScrollList(UI.contentWidth, listHeight, fullListHeight, p.scroll, offset => p.scroll = offset);
    inventory.pos(UI.inset, layout.top); box.addChild(inventory);
    inventory.setVirtualRows(kinds.length, layout.step, (rowIndex, row) => {
        const kind = kinds[rowIndex], active = selected === kind, item = TOWER_AMMO[kind];
        const tile = ctx.ui.button(row, "", 0, 0, rowWidth, () => {
            if (ctx.current !== p || ctx.game.saves.pending || p.towerChange?.submitted || p.id === kind) return;
            p.id = kind; ctx.refresh();
        }, C.muted, layout.row, true, true);
        tile.name = "ammo:" + kind;
        const face = tile.getChildByName("buttonFace") as Laya.Sprite, equippedHere = equipped === kind;
        const hints = towerAmmoActionHints(state, kind, blocked);
        const actionX = rowWidth - 154 - UI.cellActionDot.clearRight, copyWidth = actionX - 151;
        ctx.ui.choiceState(tile, active);
        ctx.ui.image(face, item.icon, 14, 32, 110, 110);
        const title = ctx.ui.label(face, `${item.name} · ${amount(state.ammoLevels[kind])} 级`, 137, 9, copyWidth, 29, C.ink, true, 43);
        const effect = ctx.ui.label(face, item.effect, 137, 53, copyWidth, 24, C.muted, false, 68);
        title.wordWrap = false; title.overflow = Laya.Text.SHRINK;
        effect.leading = 3; effect.overflow = Laya.Text.SHRINK;
        const remaining = isPaidAmmo(kind) && (day || s.night?.ammoSpent !== undefined) ? ammoRemaining(s, kind) : undefined;
        const supply = remaining === undefined ? "" : remaining ? `剩余 ${remaining} 场` : !day && equippedHere ? "本场仍可用" : "已用完";
        const status = [equippedHere ? "✓ 已装备" : "", supply].filter(Boolean).join(" · ");
        if (status) ctx.ui.label(face, status, 137, 124, copyWidth, 22, remaining === 0 && (day || !equippedHere) ? C.red : C.green, true, 36).overflow = Laya.Text.SHRINK;
        if (day) {
            ctx.ui.button(tile, "升级" + item.name, actionX, equippedHere ? 62 : 94, 154,
                () => ctx.open({ type: "ammoUpgrade", index, id: kind, back: p }), equippedHere ? C.gold : C.muted, 50, !blocked);
            if (!equippedHere) {
                ctx.ui.button(tile, "装备" + item.name, actionX, 30, 154, () => {
                    if (ctx.current !== p || ctx.game.saves.pending || p.towerChange?.submitted) return;
                    p.towerChange = { from: equipped, to: kind, level: tower.level, submitted: true };
                    ctx.send({ type: "TOWER", index, kind });
                }, C.gold, 50, !blocked);
            }
            if (hints.equip || hints.upgrade) ctx.ui.cellActionBadge(tile, hints.equip ? "AmmoEquipActionHint" : "AmmoUpgradeActionHint");
        }
    });
    const comparisonY = layout.top + listHeight + layout.gap;
    if (comparing) {
        const comparison = card(box, comparisonY, layout.compare);
        ctx.ui.label(comparison, "换装预览", 24, 11, 182, 27, C.ink, true, 34);
        ctx.ui.label(comparison, "当前", 239, 11, 128, 23, C.muted, true, 34).align = "right";
        ctx.ui.label(comparison, "换装后", 443, 11, 121, 23, C.ink, true, 34).align = "right";
        const current = towerStats(state, equipped!, tower.level), next = towerStats(state, selected, tower.level);
        const pace = nightPace(state.night);
        const entries: [string, string, string][] = [
            ["单发伤害", String(Math.floor(current.damage)), String(Math.floor(next.damage))],
            ["每秒攻击", (pace / current.interval).toFixed(2), (pace / next.interval).toFixed(2)],
            ["射程", String(Math.round(current.range)), String(Math.round(next.range))]
        ];
        if (showSlow) entries.push(["命中减速", Math.round(current.slow * 100) + "%", Math.round(next.slow * 100) + "%"]);
        else entries.push(["溅射半径", String(current.splash), String(next.splash)]);
        entries.forEach(([label, before, after], i) => {
            const y = 47 + i * 33, delta = parseFloat(after) - parseFloat(before);
            ctx.ui.label(comparison, label, 25, y, 207, 25, C.ink, false, 32);
            ctx.ui.label(comparison, before, 239, y, 128, 26, C.muted, false, 32).align = "right";
            ctx.ui.label(comparison, "→", 378, y, 48, 23, C.muted, false, 32).align = "center";
            ctx.ui.label(comparison, after, 434, y, 130, 26, delta > 0 ? C.green : delta < 0 ? C.red : C.ink, true, 32).align = "right";
        });
    }
}
