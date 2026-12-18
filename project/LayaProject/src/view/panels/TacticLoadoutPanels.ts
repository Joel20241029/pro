import { DEFAULT_TACTIC, GROUP_CHAT, LAOTANER, TACTICS, TACTIC_SLOTS, tacticDefinition, TacticDefinition } from "../../config/TacticConfig";
import { nightPace, RULE, secondsAtBattlePace, usesPercentCombat } from "../../config/RuleConfig";
import { GameState } from "../../game/GameState";
import { equippedTactics, nextTacticSlotReady, tacticRevealed, tacticUnavailableReason } from "../../game/Tactics";
import { actionHintsBlocked } from "../ActionHints";
import { ScrollList } from "../ScrollList";
import { C, UI } from "../UiTheme";
import { detailTabs } from "./PanelCards";
import { lineupPlate, rosterLawn, rosterText, ROSTER_VIEW } from "./HeroRosterArt";
import { openCardShop } from "./CardDrawNavigation";
import { Panel, PanelContext } from "./PanelContext";

/** 试玩审阅稿的逻辑尺寸。战技卡比英雄卡少一行进度，两行之间保留选中描边的空隙。 */
const GRID = { top: 455, step: 196, tileHeight: 178, height: 1060 } as const;

function hasTacticForVacantSlot(state: GameState, equipped: ReturnType<typeof equippedTactics>) {
    return equipped.includes(null) && state.tactics.learned.some(id => !equipped.includes(id));
}

/** 左侧入口和备战换装共用可办状态，普通的免费换装不常亮提醒。 */
export function tacticActionReady(state: GameState) {
    return state.phase === "DAY" && (nextTacticSlotReady(state) || hasTacticForVacantSlot(state, equippedTactics(state)));
}

/** 操作栏只列一个核心效果。数值取当前规则与守夜节奏，不从长文案截取。 */
function briefEffect(skill: TacticDefinition, pace: number) {
    const seconds = secondsAtBattlePace(skill.ticks * RULE.step, pace);
    switch (skill.effect) {
        case "ATTACK_SPEED": return `全塔攻速 +${Math.round((skill.multiplier - 1) * 100)}%`;
        case "ATTACK_DAMAGE": return `全塔伤害 +${Math.round((skill.multiplier - 1) * 100)}%`;
        case "MULTI_TARGET": return `每塔最多齐射 ${skill.targets} 个目标`;
        case "GATE_INVULNERABLE": return `城门无敌 ${seconds} 秒`;
        case "TIMED_BLAST": return `埋弹 ${seconds} 秒后引爆`;
        case "MIND_LOCK": return `全场停步 ${seconds} 秒`;
        case "DRAGON_POISON": return "来敌入场染毒";
        case "LAOTANER_CHARGE": return `滚出 ${LAOTANER.groups * LAOTANER.lanes.length} 颗粪球`;
        case "DAMAGE_SHARE": return `群内共享伤害 ${GROUP_CHAT.rounds} 轮`;
    }
}

function tacticTile(ctx: PanelContext, tile: Laya.Sprite, skill: TacticDefinition | undefined, selected: boolean, equippedAt: number, badge: boolean) {
    const side = equippedAt >= 0 ? "#66884c" : "#b68a50";
    const { width, height } = tile;
    if (selected) tile.graphics.drawRoundRect(-5, -5, width + 10, height + 10, 23, 23, 23, 23, "#ffcf46", "#ad5d1f", 3);
    tile.graphics.drawRoundRect(0, 4, width, height - 4, 18, 18, 18, 18, side);
    tile.graphics.drawRoundRect(0, 0, width, height - 5, 18, 18, 18, 18, selected ? "#ffefb9" : C.cream, side, 3);
    const port = tile.addChild(new Laya.Sprite()).pos(5, 5).size(178, 120);
    port.mouseEnabled = false;
    const mask = new Laya.Sprite();
    mask.graphics.drawRoundRect(0, 0, 178, 120, 13, 13, 13, 13, "#fff");
    port.mask = mask;
    port.graphics.drawRect(0, 0, 178, 120, !skill ? "#dfd2b2" : equippedAt >= 0 ? "#c1d998" : selected ? "#ffd16b" : "#f0d49a");
    for (let i = 0; i < 14; i++) {
        const a = i * Math.PI / 7, b = a + .2;
        port.graphics.drawPoly(89, 61, [0, 0, Math.sin(a) * 134, Math.cos(a) * 134, Math.sin(b) * 134, Math.cos(b) * 134], "#fff8ce66");
    }
    if (skill) ctx.ui.image(port, skill.icon, 35, 6, 108);
    else {
        port.graphics.drawCircle(89, 60, 45, "#e3c692", "#bda077", 3);
        ctx.ui.image(port, "icon_question", 62, 33, 54);
    }
    const mark = tile.addChild(new Laya.Sprite());
    mark.mouseEnabled = false;
    if (equippedAt >= 0) {
        mark.graphics.drawRoundRect(7, 7, 41, 37, 13, 13, 13, 13, "#517637");
        rosterText(ctx, mark, String(equippedAt + 1), 7, 25, 41, 25, C.lightEdge);
    }
    if (selected) {
        mark.graphics.drawRoundRect(1, 1, width - 2, height - 4, 18, 18, 18, 18, null, "#de820e", 5);
        const y = badge ? 51 : 23;
        mark.graphics.drawCircle(165, y, 17, "#99510f");
        mark.graphics.drawLines(165, y, [-8, 0, -2, 6, 9, -7], C.lightEdge, 4);
    }
    rosterText(ctx, tile, skill ? skill.name : "未获得", 6, 149, 176, 27, skill ? C.ink : C.muted);
}

export function drawTacticOverview(ctx: PanelContext, s: GameState, panel: Panel, available: number) {
    const { ui } = ctx, equipped = equippedTactics(s), day = s.phase === "DAY", blocked = actionHintsBlocked(ctx.game);
    const pace = nightPace(s.night), percentCombat = usesPercentCombat(s.night);
    const slot = Math.min(panel.index ?? 0, equipped.length - 1), slotReady = !ctx.game.endlessDraft && !blocked && nextTacticSlotReady(s);
    const vacantSlot = !blocked && hasTacticForVacantSlot(s, equipped) ? equipped.indexOf(null) : -1;
    const guiding = s.openingGuide && !s.openingGuide.complete && !s.tactics.equipped;
    const firstSpare = TACTICS.find(t => tacticRevealed(s, t.id) && !equipped.includes(t.id));
    // 首次装配直接指向首抽卡。自动定位、切槽、返回都不改已读记录或真实装配。
    const selected = guiding ? DEFAULT_TACTIC : panel.preview ?? panel.tacticSelection ?? equipped[slot] ?? firstSpare?.id;
    const current = selected && tacticRevealed(s, selected) ? tacticDefinition(selected, s.wave?.rhythm, pace, percentCombat) : undefined;
    const detail = !!current && panel.preview === current.id;
    const box = ctx.modal("守村战技", "", true, { width: UI.panelWidth, height: GRID.height },
        "点上方圆槽，再选战技并点装配。同一战技只能装在一处。额外槽可卸下。点「资料」查看效果、使用和传闻。");
    const scale = Math.min(1, (available - ROSTER_VIEW.safeGap) / GRID.height);
    if (scale < 1) {
        const parent = box.parent;
        box.removeSelf();
        const holder = parent.addChild(new Laya.Sprite()).size(box.width * scale, box.height * scale);
        holder.name = box.name;
        holder.mouseEnabled = true;
        holder.addChild(box).pos(0, 0).scale(scale, scale);
    }
    const backToCards = () => { delete panel.preview; ctx.refresh(); };
    if (detail || panel.back) ui.backButton(box, detail ? backToCards : () => ctx.open(panel.back!, true));

    const lawn = rosterLawn(ctx, box, false);
    for (let i = 0; i <= TACTIC_SLOTS.length; i++) {
        const id = equipped[i], skill = id ? tacticDefinition(id, s.wave?.rhythm, pace, percentCombat) : null;
        const opened = i < equipped.length, active = i === slot, x = 110 + 186 * i;
        ui.image(lawn, "ground_tower_paving", x - 82, 153, 164, 52);
        const card = ui.button(box, "", UI.inset + 4 + x - 90, 144, 180, () => {
            if (ctx.current !== panel || actionHintsBlocked(ctx.game)) return;
            if (!opened && ctx.game.endlessDraft) return;
            if (!opened) { ctx.open({ type: "tacticSlotUnlock", index: i, back: panel }); return; }
            panel.index = i;
            delete panel.scroll;
            delete panel.preview;
            delete panel.tacticSelection;
            ctx.refresh();
        }, C.muted, 216, day && !blocked && (opened || !ctx.game.endlessDraft));
        card.name = `TacticSlot:${i + 1}`;
        const face = card.getChildByName("buttonFace") as Laya.Sprite;
        const g = face.graphics;
        g.clear();
        g.drawCircle(90, 102, 58, "#59361e", "#684429", 4);
        g.drawCircle(90, 98, 58, active ? "#ffe179" : opened ? "#e8ac56" : "#98a5c1", "#673e23", 4);
        g.drawCircle(90, 98, 49, opened ? "#fff3ca" : "#dce6eb", opened ? "#ae6725" : "#6f7793", 3);
        if (active) {
            g.drawCircle(90, 98, 62, null, "#fff8b7", 4);
            g.drawPoly(90, 6, [-19, 0, 19, 0, 0, 19], "#ffd452", "#733c20", 3);
        }
        const size = skill ? 96 : 72;
        ui.image(face, skill?.icon ?? (opened ? "icon_build_plus" : "icon_slot_lock"),
            90 - size / 2, 98 - size / 2, size).name = "TacticSlotIcon";
        lineupPlate(ctx, face, 8, 170, 164, skill?.name ?? (opened ? "待装配" : "未解锁"),
            active ? "#4d742f" : opened ? "#4c3827" : "#4b5368", i + 1);
        if (slotReady && i === equipped.length) ui.cellActionBadge(card, "TacticSlotUnlockHint");
        if (!active && i === vacantSlot) ui.cellActionBadge(card, "TacticSlotActionHint");
    }
    if (detail) {
        const info = box.addChild(new Laya.Sprite()).pos(UI.inset, 401).size(UI.contentWidth, 431);
        info.name = "TacticDetails";
        ctx.art.panel(info, "panel_card", info.width, info.height);
        ui.image(info, current.icon, 25, 14, 94);
        rosterText(ctx, info, current.name, 140, 61, 425, 34, C.ink, "left");
        const section = panel.tab ?? 0;
        detailTabs(ctx, info, ["效果", "使用", "传闻"], section, 24, 122, 552, next => {
            panel.tab = next; ctx.refresh();
        });
        const timing = current.usesPerNight === undefined ? `冷却型 · ${current.cooldownSeconds} 秒`
            : `每场 ${current.usesPerNight} 次${current.usesPerNight > 1 ? ` · 冷却 ${current.cooldownSeconds} 秒` : ""}`;
        const copy = ui.label(info, [current.summary, timing, current.lore][section], 28, 202, 544, 28,
            section === 0 ? C.green : C.ink, false, 208);
        copy.overflow = Laya.Text.SHRINK;
        copy.name = ["TacticEffect", "TacticTiming", "TacticLore"][section];
    } else {
        rosterText(ctx, box, "我的战技", 34, 419, 148, 32, C.ink, "left");
        rosterText(ctx, box, `${s.tactics.learned.length} / ${TACTICS.length}`, 190, 419, 130, 26, C.muted, "left");
        if (day && !ctx.game.endlessDraft) {
            const shop = ui.button(box, "去抽卡", 464, 391, 170, () => openCardShop(ctx, panel), C.muted, 55, !blocked);
            ui.buttonIcon(shop, "icon_shop", 35);
            shop.name = "TacticShopLink";
        }
        const { columns, columnStep, tileWidth, tileInset, visibleRows } = ROSTER_VIEW;
        const locate = panel.scroll === undefined;
        const list = new ScrollList(tileWidth + columnStep * (columns - 1) + tileInset * 2 + UI.scrollGutter,
            GRID.step * visibleRows, GRID.step * Math.ceil(TACTICS.length / columns), panel.scroll, offset => panel.scroll = offset);
        box.addChild(list).pos(36 - tileInset, GRID.top);
        TACTICS.forEach((skill, index) => {
            const top = Math.floor(index / columns) * GRID.step;
            const tile = list.content.addChild(new Laya.Sprite()).size(tileWidth, GRID.tileHeight)
                .pos(tileInset + index % columns * columnStep, top + 9);
            const known = tacticRevealed(s, skill.id), active = current?.id === skill.id, at = equipped.indexOf(skill.id);
            const unread = known && !blocked && day && ctx.unreadTactic(skill.id);
            tile.name = known ? `TacticCard:${skill.id}` : "UnknownTactic";
            tacticTile(ctx, tile, known ? skill : undefined, active, at, unread);
            if (unread) ui.cellActionBadge(tile, "TacticReadHint");
            if (active && locate) list.revealRow(top, GRID.step);
            if (known && !guiding) ui.bindClick(tile, () => {
                if (ctx.current !== panel) return;
                panel.tacticSelection = skill.id;
                list.revealRow(top, GRID.step);
                ctx.refresh();
            });
        });
    }

    box.graphics.drawLine(35, 851, 633, 851, "#d0ab6e", 2);
    if (!current) {
        rosterText(ctx, box, s.tactics.learned.length ? "暂无可装配的战技" : "抽卡获得战技", 34, 942, 600, 30, C.muted);
        return;
    }
    rosterText(ctx, box, current.name, 35, 893, 192, 32, C.ink, "left");
    rosterText(ctx, box, briefEffect(current, pace), 230, 893, 404, 28, C.green, "right");
    ui.button(box, detail ? "返回卡册" : "资料", 34, 936, 196, detail ? backToCards : () => {
        if (ctx.current !== panel) return;
        panel.preview = current.id;
        panel.tab = 0;
        ctx.markTacticRead(current.id);
        ctx.refresh();
    }, C.muted, 88);
    const at = equipped.indexOf(current.id), removable = at === slot && slot > 0;
    const canEquip = day && !blocked && (removable || !tacticUnavailableReason(s, current.id, slot));
    const title = !day ? "守村中" : removable ? "卸下" : at >= 0 ? `已装在 ${at + 1} 号槽` : guiding ? "装配" : `装配到 ${slot + 1} 号槽`;
    const button = ui.button(box, title, 248, 936, 386, () => {
        const active = ctx.game.endlessDraft ?? ctx.game.state, id = current.id;
        if (!active || ctx.current !== panel || panel.pendingTactic || actionHintsBlocked(ctx.game) ||
            (removable ? equippedTactics(active)[slot] !== id : tacticUnavailableReason(active, id, slot))) return;
        panel.pendingTactic = { id: removable ? null : id, slot, openingEquip: !!guiding && !removable && id === DEFAULT_TACTIC && slot === 0 };
        ctx.send(removable ? { type: "TACTIC_CLEAR_SLOT", slot } : { type: "TACTIC_EQUIP", id, slot });
    }, removable ? C.muted : C.gold, 88, canEquip);
    if (canEquip && !equipped[slot] && !guiding) ui.actionBadge(button, "TacticChoiceActionHint");
    if (canEquip) button.name = `TacticEquip:${current.id}`;
}
