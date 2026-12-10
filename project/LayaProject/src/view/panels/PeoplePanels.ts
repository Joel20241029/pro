import { sewingSlots } from "../../game/Growth";
import { PATROL } from "../../config/PatrolConfig";
import { GameState, isElder, isWorkingAdult } from "../../game/GameState";
import { RULE } from "../../game/GameConfig";
import { C, UI } from "../UiTheme";
import { ScrollList } from "../ScrollList";
import { Panel, PanelContext } from "./PanelContext";
import { coloredName } from "../ViewText";
import { actionHintsBlocked, jobVacancyHints } from "../ActionHints";
import { residentCardText, residentListItem, RESIDENT_ROW_HEIGHT } from "./ResidentCards";

const PEOPLE_ROW = { height: RESIDENT_ROW_HEIGHT, gap: 12, actionH: 52 } as const;
/** 展开的夜间岗位最多两排，仍占虚拟列表的一个行位。 */
const NIGHT_JOB_GRID = { columns: 4, x: 108, top: 82, rowHeight: 36, rowGap: 4, columnGap: 6, right: 16 } as const;

export function drawPeoplePanel(ctx: PanelContext, s: GameState, p: Panel, safeHeight?: number) {
    const day = s.phase === "DAY", blocked = actionHintsBlocked(ctx.game);
    const jobHints = jobVacancyHints(s, blocked);
    const staffing = ctx.game.battle?.base ?? s, towers = staffing.towers;
    const canStaff = day || s.phase === "NIGHT" && !!ctx.game.battle;
    const list = s.people;
    const targetTower = p.rosterTarget === "tower" ? p.index : undefined;
    const factoryWorkers = day ? list.filter(q => q.job === "SEWING") : [];
    const factoryFull = factoryWorkers.length >= sewingSlots(s.factory.level);
    const incumbent = p.rosterTarget === "factory" ? factoryWorkers.find(q => q.id === p.id) : undefined;
    const incoming = factoryFull ? list.find(q => q.id === p.rosterIncoming && q.job !== "SEWING" && isWorkingAdult(q)) : undefined;
    if (!incoming) delete p.rosterIncoming;
    const sub = incoming ? `为 ${incoming.name} 选择一位电子厂在岗村民换岗。`
        : targetTower !== undefined ? `第 ${targetTower + 1} 塔 · 展开村民的「安排」即可换防或撤岗。`
            : p.rosterTarget === "factory" ? "电子厂 · 展开村民的「安排」即可进厂、换人或撤岗。"
                : "点「安排」管理工厂工作和驻塔。";
    const rosterTop = 166;
    const listTop = incoming ? rosterTop + 56 : rosterTop;
    const panelHeight = listTop + 3 * (PEOPLE_ROW.height + PEOPLE_ROW.gap) - PEOPLE_ROW.gap + UI.inset;
    const box = ctx.modal("村民名册", "", true, { width: UI.panelWidth, height: Math.min(panelHeight, (safeHeight ?? UI.panelHeight + 48) - 48) }, sub);
    const previous = p.back;
    if (previous) ctx.ui.backButton(box, () => ctx.open(previous, true));
    if (incoming) {
        ctx.ui.button(box, "结束选人", UI.inset, rosterTop, 146, () => {
            delete p.rosterIncoming;
            p.preview = incoming.id;
            p.rosterFocus = incoming.id;
            ctx.refresh();
        }, C.muted, 45);
    }
    if (!list.length) {
        const empty = ctx.ui.label(box, "暂时没有在册村民", UI.inset, box.height / 2 - 72, UI.contentWidth, 32, C.muted, false, 144);
        empty.name = "emptyState";
        empty.align = "center";
        empty.valign = "middle";
        return;
    }
    const { height: rowHeight, gap, actionH } = PEOPLE_ROW, rowStep = rowHeight + gap;
    const top = listTop;
    const expanded = canStaff && !incoming ? list.findIndex(q => q.id === p.preview && isWorkingAdult(q)) : -1;
    const rowCount = list.length + (expanded >= 0 ? 1 : 0);
    const rows = new ScrollList(UI.contentWidth, box.height - UI.inset - top, rowCount * rowStep - gap, p.scroll, offset => p.scroll = offset);
    rows.pos(UI.inset, top);
    box.addChild(rows);
    const buttonRight = UI.contentWidth - UI.scrollGutter - 17;
    if (p.rosterFocus) {
        const index = list.findIndex(q => q.id === p.rosterFocus);
        if (index >= 0) {
            const slot = expanded >= 0 && index > expanded ? index + 1 : index;
            rows.revealRow(slot * rowStep, index === expanded ? rowStep + rowHeight : rowHeight);
        }
        delete p.rosterFocus;
    }
    rows.setVirtualRows(rowCount, rowStep, (slot, row) => {
        if (expanded >= 0 && slot === expanded + 1) {
            const q = list[expanded];
            const canAct = () => ctx.current === p && p.preview === q.id && !actionHintsBlocked(ctx.game);
            const width = UI.contentWidth - UI.scrollGutter;
            row.name = "RosterAssignment:" + q.id;
            row.size(width, rowHeight);
            ctx.art.panel(row, "panel_card", width, rowHeight);
            residentCardText(ctx, row, "工厂", 22, 19, 81, 54, 28, C.ink, true);
            residentCardText(ctx, row, "驻塔", 22, 95, 81, 54, 28, C.ink, true);
            row.graphics.drawLine(21, rowHeight / 2, width - 21, rowHeight / 2, C.trim, 1);
            const built = towers.map((tower, index) => ({ tower, index })).filter(({ tower }) => tower.kind);
            if (day) {
                const atFactory = q.job === "SEWING", replacing = incumbent && incumbent.id !== q.id;
                const action = atFactory ? "撤掉工厂岗位" : factoryFull ? replacing ? "接替当前工人" : "换到电子厂" : "安排进厂";
                ctx.ui.button(row, action, 108, 14, 201, () => {
                    if (!canAct()) return;
                    if (atFactory) ctx.send({ type: "JOB", id: q.id, job: "WAITING" });
                    else if (factoryFull && replacing) ctx.send({ type: "JOB", id: q.id, job: "SEWING", replace: incumbent.id });
                    else if (factoryFull) {
                        p.rosterIncoming = q.id;
                        p.rosterFocus = factoryWorkers[0].id;
                        ctx.refresh();
                    } else ctx.send({ type: "JOB", id: q.id, job: "SEWING" });
                }, atFactory ? C.muted : C.gold, 55, !blocked);
                if (!atFactory && !factoryFull && replacing) {
                    ctx.ui.button(row, "接替当前工人", 321, 14, 201, () => {
                        if (canAct()) ctx.send({ type: "JOB", id: q.id, job: "SEWING", replace: incumbent.id });
                    }, C.muted, 55, !blocked);
                }
            } else residentCardText(ctx, row, "工厂岗位在备战时调整", 108, 14, width - 124, 55, 25, C.muted);
            if (!built.length) {
                residentCardText(ctx, row, "暂无已建塔位", 108, 95, width - 124, 54, 26, C.muted);
            } else {
                const grid = NIGHT_JOB_GRID, multiple = built.length > grid.columns;
                const cellWidth = (width - grid.x - grid.right - grid.columnGap * (grid.columns - 1)) / grid.columns;
                built.forEach(({ tower, index }, i) => {
                    const current = tower.operator === q.id;
                    const x = grid.x + i % grid.columns * (cellWidth + grid.columnGap);
                    const y = multiple ? grid.top + Math.floor(i / grid.columns) * (grid.rowHeight + grid.rowGap) : 95;
                    const label = current ? `撤${index + 1}塔` : `第${index + 1}塔`;
                    ctx.ui.button(row, label, x, y, cellWidth, () => {
                        if (!canAct()) return;
                        const id = current ? null : q.id;
                        if (day) ctx.send({ type: "OPERATOR", index, id });
                        else ctx.game.reassign(index, id);
                    }, current ? C.muted : index === targetTower ? C.green : C.gold, multiple ? grid.rowHeight : 54, !blocked);
                });
            }
            return;
        }
        const i = expanded >= 0 && slot > expanded ? slot - 1 : slot;
        const q = list[i];
        const stationed = towers.findIndex(t => t.operator === q.id);
        const duty = stationed >= 0 ? `驻守第 ${stationed + 1} 塔` : q.id === staffing.patrol.captain ? PATROL.role : "空闲";
        const activity = isElder(q) ? `养老还剩 ${q.elderNights} 天`
            : !q.adult ? `成长 ${q.growth}/${RULE.growNights} 天`
                : `工厂 · ${q.job === "SEWING" ? "电子厂上班" : "空闲"}\n防守 · ${duty}`;
        const desc = `${coloredName(q)}\n${activity}`;
        const entry = residentListItem(ctx, row, desc, ctx.art.portraitId(q),
            () => ctx.open({ type: "person", id: q.id, back: p }), q.job);
        row.name = `RosterPerson:${q.id}`;
        const canArrange = canStaff && isWorkingAdult(q);
        const copy = entry?.getChildByName("buttonFace")?.getChildByName("buttonText") as Laya.Text | undefined;
        if (copy) {
            copy.y = canArrange ? 26 : 37;
            copy.height = 116;
            copy.fontSize = 26;
            if (canArrange) copy.width -= 124;
        }
        if (!canArrange) return;
        const actionWidth = 118, x = buttonRight - actionWidth, y = (rowHeight - actionH) / 2;
        if (incoming) {
            if (q.job === "SEWING") ctx.ui.button(row, "换下", x, y, actionWidth, () => {
                if (ctx.current !== p || actionHintsBlocked(ctx.game)) return;
                const returned: Panel = { ...p, preview: incoming.id, rosterFocus: incoming.id, rosterIncoming: undefined, pendingChoice: undefined };
                p.pendingChoice = { accepted: next => next.people.some(person => person.id === incoming.id && person.job === "SEWING"), back: returned };
                ctx.send({ type: "JOB", id: incoming.id, job: "SEWING", replace: q.id });
            }, C.gold, actionH, !blocked);
            return;
        }
        const isOpen = i === expanded;
        ctx.ui.button(row, isOpen ? "收起" : "安排", x, y, actionWidth, () => {
            if (isOpen) delete p.preview;
            else {
                p.preview = q.id;
                p.rosterFocus = q.id;
            }
            ctx.refresh();
        }, isOpen ? C.muted : C.gold, actionH, !blocked);
        if (!isOpen && q.job === "WAITING" && jobHints.SEWING)
            ctx.ui.cellActionBadge(entry, "JobPersonActionHint");
    });
}
