import { FACTORY_NAME, nightPace } from "../../config/RuleConfig";
import { isPaidAmmo, STARTER_AMMO, TOWER_AMMO, TOWER_BUILD_COINS } from "../../config/DefenseConfig";
import { ammoRemaining } from "../../game/AmmoSupply";
import { towerStats } from "../../game/TowerStats";
import { selectedPatrolMode } from "../../game/PatrolSkills";
import { patrolCost } from "../../game/PatrolRules";
import { PATROL } from "../../config/PatrolConfig";
import { HERO } from "../../config/HeroConfig";
import { capacity, person } from "../../game/VillageRules";
import { replacementOperators } from "../../game/VillageJobs";
import { GameState, ownsTowerAmmo } from "../../game/GameState";
import { RULE, TowerKind } from "../../game/GameConfig";
import { gateCapacity, gateRepairQuote, repairCost, residentialCost, residentialUpgradeReason, upgradeCost, upgradeUnavailableReason } from "../../game/Growth";
import { C, UI } from "../UiTheme";
import { GATE_CLOSED_FRAME, PATROL_BOOTH_FRAME } from "../BuildingLayout";
import { FACTORY_FRAME, HERO_COMMITTEE_FRAME } from "../config/VillageSceneConfig";
import { HUD } from "../config/HudConfig";
import { ScrollList } from "../ScrollList";
import { Panel, PanelContext } from "./PanelContext";
import { amount, coloredName, growthPreview } from "../ViewText";
import { actionHintsBlocked, constructionHints, towerActionHints, towerAmmoActionHints } from "../ActionHints";
import { orderPanelRows } from "./PanelListOrder";
import type { CoinCost } from "../UiWidgets";

/** 弹药单列卡片承载大图和操作，比较区独立于列表滚动。单位为逻辑像素。 */
const AMMO_LAYOUT = { top: 116, row: 140, step: 152, listMax: 368, gap: 14, compare: 190, safeMargin: 32 } as const;

export function houseExpansionSpend(s: GameState) {
    return {
        title: "增建民居", actionText: "确认增建", image: "motion_house_body",
        detail: capacity(s) < RULE.populationCap ? "住房 +1" : "住房容量已满",
        coins: residentialCost(s.houses).coins, showBadge: true
    };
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
        const footer = to ? 300 : 352;
        const box = ctx.modal(to ? "建造石炮塔" : "升级塔身", "", false, { width: 586, height: footer + UI.action.pairHeight + UI.action.bottom });
        const description = `第 ${index + 1} 塔位\n${to ? `初始弹药 · ${TOWER_AMMO[kind].name}` : `${amount(level)} → ${amount(level + 1)} 级`}`;
        ctx.ui.image(box, "cannon_portrait", 61, 110, 104);
        const details = ctx.ui.label(box, description, 175, 111, 355, 30, C.cream, true, 92);
        details.align = "center";
        if (!to) {
            const operator = tower?.operator ? person(s, tower.operator) : undefined;
            const current = towerStats(s, kind, level, operator), next = towerStats(s, kind, level + 1, operator);
            ctx.ui.label(box, `单发伤害 ${growthPreview(Math.floor(current.damage), Math.floor(next.damage))}`,
                34, 213, 518, 26, C.green, true, 40).align = "center";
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
    if (p.type === "build") {
        const height = Math.min(UI.panelHeight, availableHeight - 32);
        const box = ctx.modal("建设村落", "", true, { width: UI.panelWidth, height },
            "费用标红表示余额不足。扩建民居增加住房。");
        const hints = constructionHints(s, blocked);
        const gateEffect = `耐久上限 ${growthPreview(gateCapacity(s), gateCapacity({ ...s, gateLevel: s.gateLevel + 1 }))}`;
        const gateCost = upgradeCost("GATE", s.gateLevel);
        const entries: Array<{
            id: string; icon: string; title: string; effect: string; cost: CoinCost | null;
            reason: string | null; verb: string; action: () => void;
        }> = [
            { id: "FACTORY", icon: FACTORY_FRAME, title: `${FACTORY_NAME} · ${amount(s.factory.level)} 级`,
                effect: "守村追加 · 安排进厂", cost: null, reason: null, verb: "去查看",
                action: () => ctx.open({ type: "factory", back: p }) },
            { id: "GATE", icon: GATE_CLOSED_FRAME, title: `城门加固 · ${amount(s.gateLevel)} 级`,
                effect: gateEffect, cost: gateCost, reason: upgradeUnavailableReason(s, gateCost), verb: "升级",
                action: () => ctx.confirmSpend({ title: "升级城门", actionText: "确认升级", image: GATE_CLOSED_FRAME,
                    detail: gateEffect, coins: gateCost.coins, showBadge: true }, () => ctx.send({ type: "BUILD", kind: "GATE" })) }
        ];
        const level = s.patrol.level, mode = selectedPatrolMode(s);
        entries.unshift({
            id: "PATROL", icon: PATROL_BOOTH_FRAME,
            title: `${PATROL.building} · ${amount(level)} 级`,
            effect: mode ? `已选用 · ${PATROL[mode].name}` : "尚未学会技能",
            cost: patrolCost(s), reason: null, verb: "去查看", action: () => ctx.open({ type: "patrol", back: p })
        });
        entries.unshift({ id: "HERO_COMMITTEE", icon: HERO_COMMITTEE_FRAME, title: HERO.committeeName,
            effect: "查看和安排英雄", cost: null, reason: null, verb: "去查看",
            action: () => ctx.open({ type: "heroCommittee", back: p }) });
        const houseCost = residentialCost(s.houses), repair = gateRepairQuote(s);
        const expansion = houseExpansionSpend(s);
        const confirmRepair = (full: boolean) => {
            const restored = full ? repair.maximum : Math.min(repair.maximum, s.gate + repair.perRepair);
            ctx.confirmSpend({
                title: full ? "修满城门" : "修复城门", actionText: full ? "确认修满" : "确认修复",
                image: GATE_CLOSED_FRAME, detail: `耐久 ${growthPreview(s.gate, restored)}`,
                coins: full ? repair.fullCost : repairCost(s), showBadge: true
            }, () => ctx.send({ type: "REPAIR", full }));
        };
        entries.push(
            { id: "HOUSE", icon: "motion_house_body", title: `民居扩建 · ${amount(s.houses)} 级`,
                effect: expansion.detail, cost: houseCost,
                reason: residentialUpgradeReason(s), verb: "增建",
                action: () => ctx.confirmSpend(expansion, () => ctx.send({ type: "BUILD", kind: "HOUSE" })) },
            { id: "REPAIR", icon: GATE_CLOSED_FRAME, title: "修复城门", effect: `当前耐久 ${amount(s.gate)}/${amount(gateCapacity(s))}`, cost: s.gate >= gateCapacity(s) ? null : { coins: repairCost(s) },
                reason: !day ? "请在备战时修门" : s.gate >= gateCapacity(s) ? "城门完好，无需修复" : s.coins < repairCost(s) ? "尔币不足" : null, verb: "修复", action: () => confirmRepair(false) }
        );
        const priority = (id: string) => id === "REPAIR" && hints.REPAIR && s.gate / gateCapacity(s) < HUD.gate.dangerRatio ? 3
            : id === "HOUSE" && hints.HOUSE && s.people.length >= capacity(s) && capacity(s) < RULE.populationCap ? 2 : 0;
        entries.sort((a, b) => priority(b.id) - priority(a.id));
        const step = UI.buildRowHeight + UI.buildRowGap;
        const top = 119;
        const rows = new ScrollList(UI.contentWidth, height - top - 41, entries.length * step - UI.buildRowGap, p.scroll, offset => p.scroll = offset);
        rows.pos(UI.inset, top); box.addChild(rows);
        orderPanelRows(p, entries, row => row.id, row => row.reason === null).forEach((row, i) => {
            const fullRepair = row.id === "REPAIR" && repair.count > 1 ? {
                coins: repair.fullCost, enabled: day && s.coins >= repair.fullCost,
                action: () => confirmRepair(true)
            } : undefined;
            const cell = ctx.ui.buildRow(rows.content, i * step, row.icon, row.title, row.effect, s, row.cost, row.reason, row.action, row.verb, fullRepair);
            if (row.id === "PATROL") cell.name = "PatrolConstructionCard";
            if (hints[row.id as keyof typeof hints]) {
                const hint = fullRepair ? (fullRepair.enabled ? "RepairFullActionHint" : "RepairActionHint")
                    : row.id === "PATROL" ? "PatrolActionDot" : "BuildActionHint";
                ctx.ui.cellActionBadge(cell, hint);
            }
        });
        return;
    }
    const index = p.index!, state = ctx.game.battle?.base ?? s, tower = state.towers[index];
    const equipped = tower.kind, operator = tower.operator ? person(state, tower.operator) : undefined;
    const card = (box: Laya.Sprite, y: number, height: number) => {
        const node = new Laya.Sprite().size(UI.contentWidth, height); node.pos(UI.inset, y);
        ctx.art.panel(node, "panel_card", UI.contentWidth, height); box.addChild(node);
        return node;
    };
    if (p.type === "tower") {
        const hints = towerActionHints(state, index, blocked);
        const box = ctx.modal(equipped ? "石炮塔" : "空塔位", "", true,
            { width: UI.panelWidth, height: equipped ? 720 : 480 }, "建成后自动补上可用成年人。进村民名册可调整驻守，主动撤岗的塔会留空。备战时可换装拥有的弹药。同种弹药等级全村共享。");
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
        const garrison = card(box, 370, 91);
        if (operator) ctx.ui.image(garrison, ctx.art.portraitId(operator), 16, 8, 74);
        const operatorName = ctx.ui.label(garrison, operator ? coloredName(operator) : "无人驻守", 104, 9, 300, 30, C.ink, true, 37);
        operatorName.wordWrap = false; operatorName.overflow = Laya.Text.SHRINK;
        ctx.ui.label(garrison, operator ? "驻塔" : "停火", 104, 49, 300, 24, operator ? C.muted : C.red, false, 30);
        const staff = ctx.ui.button(garrison, "安排驻守", 421, 17, 143,
            () => ctx.open({ type: "people", rosterTarget: "tower", index, preview: operator?.id, rosterFocus: operator?.id, back: p }), C.muted, 56,
            !blocked && (!!operator || replacementOperators(state, index).length > 0));
        staff.name = "TowerRosterLink";
        if (hints.staff) ctx.ui.cellActionBadge(garrison, "TowerStaffActionHint");
        const stats = towerStats(state, equipped, tower.level, operator), combat = card(box, 472, 115);
        const entries = [["单发伤害", Math.floor(stats.damage)], ["每秒攻击", (operator ? nightPace(state.night) * stats.speed / stats.interval : 0).toFixed(2)], ["射程", Math.round(stats.range)]];
        const inset = UI.frameText.compactX, columnWidth = (combat.width - 2 * inset) / entries.length;
        entries.forEach(([name, value], i) => {
            const x = inset + i * columnWidth;
            ctx.ui.label(combat, String(name), x, 12, columnWidth, 25, C.muted, false, 38).align = "center";
            const number = ctx.ui.label(combat, String(value), x, 51, columnWidth, 33, C.green, true, 48);
            number.align = "center"; number.wordWrap = false; number.overflow = Laya.Text.SHRINK;
        });
        if (operator && stats.speed !== 1) {
            const bonus = Math.round((stats.speed - 1) * 100);
            ctx.ui.label(box, `${coloredName(operator)} · 攻速 ${bonus > 0 ? "+" : ""}${bonus}%`, UI.inset, 594, UI.contentWidth, 24, C.green, true, 37).align = "center";
        }
        const upgrade = ctx.ui.centerButton(box, "升级塔身", 636, () => ctx.open({ type: "towerConfirm", index, back: p,
            towerChange: { from: equipped, level: tower.level } }), C.gold, day && !blocked, 258, 58);
        if (hints.upgrade) ctx.ui.actionBadge(upgrade, "TowerUpgradeActionHint");
        return;
    }
    const selected = p.id as TowerKind, ammo = TOWER_AMMO[selected], level = state.ammoLevels[selected];
    const selectedHints = towerAmmoActionHints(state, selected, blocked);
    if (p.type === "ammoUpgrade") {
        const cost = upgradeCost("AMMO", level);
        const current = towerStats(state, selected, tower.level, operator).damage;
        const upgraded = { ...state, ammoLevels: { ...state.ammoLevels, [selected]: level + 1 } };
        const next = towerStats(upgraded, selected, tower.level, operator).damage;
        const before = Math.floor(current), after = Math.floor(next), gain = after - before;
        const footer = gain ? 370 : 400;
        const box = ctx.modal("升级弹药", "", false, { width: UI.panelWidth, height: footer + 99 });
        ctx.ui.image(box, ammo.icon, 63, 123, 92);
        ctx.ui.label(box, `${ammo.name}  ${level} → ${level + 1} 级`, 184, 119, 435, 32, C.ink, true, 52);
        ctx.ui.label(box, "全村使用此弹药的塔同步提升", 184, 173, 435, 25, C.muted, false, 50);
        ctx.ui.label(box, `本塔单发伤害  ${amount(before)} → ${amount(after)}${gain ? `（+${amount(gain)}）` : ""}`,
            UI.inset, 225, UI.contentWidth, 29, gain ? C.green : C.ink, true, 44).align = "center";
        if (!gain) ctx.ui.label(box, `取整前伤害 +${Number((next - current).toFixed(2))}`,
            UI.inset, 269, UI.contentWidth, 24, C.muted, false, 30).align = "center";
        ctx.ui.coinCost(box, s, cost, 120, footer - 91, 420, 50);
        const reason = upgradeUnavailableReason(s, cost);
        if (reason) ctx.ui.costReason(box, reason, UI.inset, footer - 44, UI.contentWidth, 36, 23);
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
        ctx.ui.image(face, item.icon, 14, 15, 110, 110);
        const title = ctx.ui.label(face, `${item.name} · ${amount(state.ammoLevels[kind])} 级`, 137, 18, copyWidth, 29, C.ink, true, 43);
        const effect = ctx.ui.label(face, item.effect, 137, 65, copyWidth, 24, C.muted, false, 36);
        for (const text of [title, effect]) { text.wordWrap = false; text.overflow = Laya.Text.SHRINK; }
        const remaining = isPaidAmmo(kind) && (day || s.night?.ammoSpent !== undefined) ? ammoRemaining(s, kind) : undefined;
        const supply = remaining === undefined ? "" : remaining ? `剩余 ${remaining} 场` : !day && equippedHere ? "本场仍可用" : "已用完";
        const status = [equippedHere ? "✓ 已装备" : "", supply].filter(Boolean).join(" · ");
        if (status) ctx.ui.label(face, status, 137, 104, copyWidth, 22, remaining === 0 && (day || !equippedHere) ? C.red : C.green, true, 25).overflow = Laya.Text.SHRINK;
        if (day) {
            ctx.ui.button(tile, "升级" + item.name, actionX, equippedHere ? 43 : 77, 154,
                () => ctx.open({ type: "ammoUpgrade", index, id: kind, back: p }), equippedHere ? C.gold : C.muted, 50, !blocked);
            if (!equippedHere) {
                ctx.ui.button(tile, "装备" + item.name, actionX, 13, 154, () => {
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
        const current = towerStats(state, equipped!, tower.level, operator), next = towerStats(state, selected, tower.level, operator);
        const pace = nightPace(state.night);
        const entries: [string, string, string][] = [
            ["单发伤害", String(Math.floor(current.damage)), String(Math.floor(next.damage))],
            ["每秒攻击", (operator ? pace * current.speed / current.interval : 0).toFixed(2), (operator ? pace * next.speed / next.interval : 0).toFixed(2)],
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
