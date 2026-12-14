import { DEFAULT_TACTIC, TACTICS, TACTIC_SLOTS, tacticDefinition } from "../../config/TacticConfig";
import { nightPace, usesPercentCombat } from "../../config/RuleConfig";
import { GameState } from "../../game/GameState";
import { equippedTactics, nextTacticSlotReady, tacticRevealed, tacticUnavailableReason } from "../../game/Tactics";
import { actionHintsBlocked } from "../ActionHints";
import { ScrollList } from "../ScrollList";
import { C, UI } from "../UiTheme";
import { detailTabs, DETAIL_TABS } from "./PanelCards";
import { openCardShop } from "./CardDrawNavigation";
import { Panel, PanelContext } from "./PanelContext";

/** 圆槽、大图卡和跳过引导的视觉尺寸，调整时须保留滚动区与按钮之间的空隙。 */
const LAYOUT = {
    height: 930, margin: 48, width: 584, bottom: 43,
    slot: { top: 151, width: 188, height: 174, gap: 18, circleY: 85, radius: 45, icon: 68 }
} as const;

/** 已学且没在任何槽携带的战技才可以填入空槽。 */
function hasTacticForVacantSlot(state: GameState, equipped: ReturnType<typeof equippedTactics>) {
    return equipped.includes(null) && state.tactics.learned.some(id => !equipped.includes(id));
}

/** 左侧入口和备战换装共用可办状态，普通的免费换装不常亮提醒。 */
export function tacticActionReady(state: GameState) {
    return state.phase === "DAY" && (nextTacticSlotReady(state) || hasTacticForVacantSlot(state, equippedTactics(state)));
}

function compactLabel(ctx: PanelContext, parent: Laya.Sprite, text: string, x: number, y: number, width: number, height: number,
    font: number, color = C.ink, bold = false) {
    const label = ctx.ui.label(parent, text, x, y, width, font, color, bold, height);
    label.wordWrap = false;
    label.overflow = Laya.Text.SHRINK;
    return label;
}

function roundMedallion(ctx: PanelContext, face: Laya.Sprite, icon: string, x: number, y: number, radius: number, iconSize: number, locked = false) {
    face.graphics.drawCircle(x, y, radius, locked ? C.lockedFill : C.actionFace, locked ? C.lockedRim : C.outline, 5);
    face.graphics.drawCircle(x, y, radius - 7, null, locked ? C.blueArt : C.actionLip, 3);
    const image = ctx.ui.image(face, icon, x - iconSize / 2, y - iconSize / 2, iconSize);
    image.name = "TacticSlotIcon";
}

export function drawTacticOverview(ctx: PanelContext, s: GameState, panel: Panel, available: number) {
    const equipped = equippedTactics(s), spec = LAYOUT.slot, day = s.phase === "DAY", blocked = actionHintsBlocked(ctx.game);
    const pace = nightPace(s.night), percentCombat = usesPercentCombat(s.night);
    const slot = Math.min(panel.index ?? 0, equipped.length - 1), slotReady = !blocked && nextTacticSlotReady(s);
    const vacantSlot = !blocked && hasTacticForVacantSlot(s, equipped) ? equipped.indexOf(null) : -1;
    const height = Math.min(LAYOUT.height, available - LAYOUT.margin);
    const listTop = spec.top + spec.height + 57, rowHeight = 147, step = rowHeight + 12;
    const actionX = 416, actionY = 47, actionWidth = 153, actionHeight = 60;
    const box = ctx.modal("守村战技", "", true, { width: UI.panelWidth, height },
        "点圆槽选要调整的位置，再从下方装配。点「资料」查看战技效果。");
    if (panel.back) ctx.ui.backButton(box, () => ctx.open(panel.back!, true));
    compactLabel(ctx, box, "出战槽位", UI.inset, 110, 220, 34, 28, C.ink, true);

    for (let i = 0; i <= TACTIC_SLOTS.length; i++) {
        const id = equipped[i], skill = id ? tacticDefinition(id, s.wave?.rhythm, pace, percentCombat) : null, opened = i < equipped.length, active = i === slot;
        const x = UI.inset + i * (spec.width + spec.gap);
        const card = ctx.ui.button(box, "", x, spec.top, spec.width, () => {
            if (ctx.current !== panel) return;
            if (!opened) { ctx.open({ type: "tacticSlotUnlock", index: i, back: panel }); return; }
            if (i !== slot && id === null) { delete panel.scroll; delete panel.preview; }
            panel.index = i;
            ctx.refresh();
        }, C.muted, spec.height, day && !blocked);
        card.name = `TacticSlot:${i + 1}`;
        const face = card.getChildByName("buttonFace") as Laya.Sprite;
        face.graphics.clear();
        ctx.art.panel(face, active ? "panel_card_fern" : opened ? "panel_card" : "panel_card_blue", spec.width, spec.height);
        const ink = opened ? C.ink : C.muted;
        compactLabel(ctx, face, `第 ${i + 1} 槽`, 12, 9, spec.width - 24, 30, 24, ink, true).align = "center";
        roundMedallion(ctx, face, skill?.icon ?? (opened ? "icon_build_plus" : "icon_slot_lock"), spec.width / 2,
            spec.circleY, spec.radius, opened ? spec.icon : 52, !opened);
        compactLabel(ctx, face, skill?.name ?? (opened ? "空槽位" : "未解锁"), 12, 136, spec.width - 24, 27, 25, ink, true).align = "center";
        if (slotReady && i === equipped.length) ctx.ui.cellActionBadge(card, "TacticSlotUnlockHint");
        if (!active && i === vacantSlot) ctx.ui.cellActionBadge(card, "TacticSlotActionHint");
    }
    compactLabel(ctx, box, `战技列表 · 第 ${slot + 1} 槽`, UI.inset, listTop - 46, UI.contentWidth, 36, 29, C.ink, true);

    const expandedId = panel.preview, detail = new Laya.Sprite();
    let detailHeight = 0;
    if (expandedId) {
        const skill = tacticDefinition(expandedId, s.wave?.rhythm, pace, percentCombat), known = tacticRevealed(s, expandedId);
        detail.name = "TacticDetails";
        const section = panel.tab ?? 0;
        let y = 15;
        const paragraph = (copy: string, color: string, name: string) => {
            const text = ctx.ui.label(detail, copy, 24, y, LAYOUT.width - 48, 27, color, false, UI.panelHeight);
            text.name = name;
            text.height = Math.ceil(text.textHeight) + 4;
            y += text.height + 13;
        };
        if (known) {
            detailTabs(ctx, detail, ["效果", "使用", "传闻"], section, 24, y, LAYOUT.width - 48, next => {
                panel.tab = next; ctx.refresh();
            });
            y += DETAIL_TABS.height + 13;
            if (section === 0) paragraph(skill.summary, C.green, "TacticEffect");
            if (section === 1) {
                const timing = skill.usesPerNight === undefined ? `冷却型 · ${skill.cooldownSeconds} 秒`
                    : `每场 ${skill.usesPerNight} 次${skill.usesPerNight > 1 ? ` · 冷却 ${skill.cooldownSeconds} 秒` : ""}`;
                paragraph(timing, C.muted, "TacticTiming");
            }
            if (section === 2) paragraph(skill.lore, C.ink, "TacticLore");
        } else paragraph("在商城用通用彩蛋券抽到战技后，可在这里查看资料并装配。", C.muted, "TacticLockedHint");
        detailHeight = y + 5;
        detail.size(LAYOUT.width, detailHeight);
        ctx.art.panel(detail, "panel_card", LAYOUT.width, detailHeight);
    }

    const detailSpace = detailHeight ? detailHeight + 7 : 0;
    const guiding = s.openingGuide && !s.openingGuide.complete && !s.tactics.equipped;
    const bottom = height - LAYOUT.bottom;
    // 首次进入空槽时只定位一项可装战技。之后保留玩家自己滚动、展开资料的位置。
    let revealVacancy = day && !blocked && slot > 0 && equipped[slot] === null && panel.scroll === undefined;
    const list = new ScrollList(UI.contentWidth, bottom - listTop, TACTICS.length * step - (step - rowHeight) + detailSpace,
        panel.scroll ?? 0, offset => panel.scroll = offset);
    list.pos(UI.inset, listTop); box.addChild(list);

    let y = 0;
    for (const [index, { id }] of TACTICS.entries()) {
        const skill = tacticDefinition(id, s.wave?.rhythm, pace, percentCombat), revealed = tacticRevealed(s, id);
        const equippedAt = equipped.indexOf(id), expanded = expandedId === id;
        const removable = equippedAt === slot && slot > 0;
        const hasAction = revealed && day && (equippedAt < 0 || removable);
        const reason = equippedAt < 0 && revealed ? tacticUnavailableReason(s, id, slot) : null;
        const row = new Laya.Sprite();
        row.name = revealed ? `TacticCard:${id}` : "UnknownTactic";
        row.pos(0, y).size(LAYOUT.width, rowHeight); list.content.addChild(row);
        ctx.art.panel(row, revealed ? (equippedAt === slot ? "panel_card_fern" : "panel_card") : "panel_card_blue", row.width, rowHeight);
        if (equippedAt === slot) row.graphics.drawRoundRect(3, 3, row.width - 6, rowHeight - 6, 14, 14, 14, 14, null, C.selection, 3);
        const rowTop = y, infoWidth = hasAction || !revealed ? actionX - 8 : row.width;
        const inspect = ctx.ui.button(row, "", 0, 0, infoWidth, () => {
            if (ctx.current !== panel) return;
            panel.preview = expanded ? undefined : id;
            panel.tab = 0;
            if (!expanded) {
                if (revealed) ctx.markTacticRead(id);
                const previous = TACTICS.findIndex(t => t.id === expandedId);
                const nextTop = rowTop - (previous >= 0 && previous < index ? detailSpace : 0);
                const scroll = (panel.scroll ?? 0) - (nextTop < rowTop ? detailSpace : 0);
                panel.scroll = Math.max(0, scroll, nextTop + rowHeight + 88 - list.height);
            }
            ctx.refresh();
        }, C.muted, rowHeight);
        inspect.name = "TacticInspect";
        const face = inspect.getChildByName("buttonFace") as Laya.Sprite;
        face.graphics.clear();
        const cy = rowHeight / 2;
        if (revealed) roundMedallion(ctx, face, skill.icon, 71, cy, 52, 90);
        else {
            face.graphics.drawCircle(71, cy, 52, C.lockedFill, C.lockedRim, 3);
            const size = 64;
            ctx.ui.image(face, "icon_question", 71 - size / 2, cy - size / 2, size);
        }
        const unread = !blocked && day && revealed && !expanded && ctx.unreadTactic(id);
        const caretX = infoWidth - UI.cellActionDot.clearRight - 22;
        const titleWidth = caretX - 150;
        compactLabel(ctx, face, revealed ? skill.name : "未知战技", 137, 15, titleWidth, 42, 32, C.ink, true);
        {
            const arrow = new Laya.Sprite();
            arrow.name = "TacticCaret";
            arrow.pos(caretX, 40).scale(1, expanded ? -1 : 1);
            arrow.mouseEnabled = false;
            arrow.graphics.drawLines(0, 0, [-10, -4, 0, 5, 10, -4], C.timber, 3);
            face.addChild(arrow);
        }
        const copy = compactLabel(ctx, face, revealed ? expanded ? "收起资料" : "资料" : "抽到后揭晓",
            137, 59, titleWidth, 38, 25, C.muted);
        copy.valign = "middle";
        if (equippedAt >= 0) compactLabel(ctx, face, `✓ 已装第 ${equippedAt + 1} 槽`, 137, 106, titleWidth, 28, 24, C.green, true);
        const actionHint = hasAction && !blocked && !reason && !removable &&
            (!equipped[slot] || unread);

        if (!revealed && day) {
            const link = ctx.ui.button(row, "去抽卡 ›", actionX, actionY, actionWidth,
                () => openCardShop(ctx, panel), C.green, actionHeight, !blocked);
            link.name = "TacticShopLink";
        }
        if (hasAction) {
            const action = ctx.ui.button(row, removable ? "卸下" : "装配", actionX, actionY, actionWidth, () => {
                const active = ctx.game.state;
                if (!active || ctx.current !== panel || panel.pendingTactic || actionHintsBlocked(ctx.game) ||
                    (removable ? equippedTactics(active)[slot] !== id : tacticUnavailableReason(active, id, slot))) return;
                panel.pendingTactic = { id: removable ? null : id, slot,
                    openingEquip: !!guiding && !removable && id === DEFAULT_TACTIC && slot === 0 };
                ctx.send(removable ? { type: "TACTIC_CLEAR_SLOT", slot } : { type: "TACTIC_EQUIP", id, slot });
            }, removable ? C.muted : C.gold, actionHeight, !blocked && !reason);
            action.name = `TacticEquip:${id}`;
            if (guiding && id === DEFAULT_TACTIC) list.revealRow(y + actionY, actionHeight);
            if (revealVacancy && !removable && !reason) {
                list.revealRow(y, rowHeight);
                revealVacancy = false;
            }
            if (reason) ctx.ui.costReason(row, reason, actionX, 110, actionWidth, 26, 22);
        }
        if (actionHint || unread) ctx.ui.cellActionBadge(row, actionHint ? "TacticChoiceActionHint" : "TacticReadHint");
        y += step;
        if (expanded) {
            detail.pos(0, y - 5); list.content.addChild(detail);
            y += detailSpace;
        }
    }
}
