import { HERO_CARD_ROSTER } from "../../config/HeroCardConfig";
import { sewingSlots } from "../../game/Growth";
import { PATROL } from "../../config/PatrolConfig";
import { person, canMarry } from "../../game/VillageRules";
import { GameState, isElder, isAvailableAdult, isExploring, Person } from "../../game/GameState";
import { expeditionNightsLeft } from "../../game/Expedition";
import { RULE, TRAITS } from "../../game/GameConfig";
import { C, UI } from "../UiTheme";
import { ScrollList } from "../ScrollList";
import { Panel, PanelContext } from "./PanelContext";
import { coloredName } from "../ViewText";
import { replayButtonPress } from "../ButtonFeedback";
import { actionHintsBlocked, jobVacancyHints } from "../ActionHints";
import { residentCardText, residentListItem, RESIDENT_ROW_HEIGHT } from "./ResidentCards";

const HISTORY_TABS = ["最近", "珍藏", "英雄"] as const;
const PEOPLE_ROW = { height: RESIDENT_ROW_HEIGHT, gap: 12, actionY: 103, actionH: 52 } as const;
/** 展开的夜间岗位最多两排，仍占虚拟列表的一个行位。 */
const NIGHT_JOB_GRID = { columns: 4, x: 108, top: 82, rowHeight: 36, rowGap: 4, columnGap: 6, right: 16 } as const;

export function drawPeoplePanel(ctx: PanelContext, s: GameState, p: Panel, safeHeight?: number) {
    const day = s.phase === "DAY", blocked = actionHintsBlocked(ctx.game);
    const jobHints = jobVacancyHints(s, blocked);
    const staffing = ctx.game.battle?.base ?? s, towers = staffing.towers;
    const canStaff = day || s.phase === "NIGHT" && !!ctx.game.battle;
    const roster = p.type === "people";
    if (roster || p.type === "history" || p.type === "partners") {
        let list: Person[] = s.people;
        const selecting = p.type === "partners" && !!p.a;
        const rosterTab = p.tab ?? 0;
        const targetTower = p.rosterTarget === "tower" ? p.index : undefined;
        const factoryWorkers = roster && day ? list.filter(q => q.job === "SEWING") : [];
        const factoryFull = factoryWorkers.length >= sewingSlots(s.factory.level);
        const incumbent = p.rosterTarget === "factory" ? factoryWorkers.find(q => q.id === p.id) : undefined;
        const incoming = factoryFull ? list.find(q => q.id === p.rosterIncoming && q.job !== "SEWING" && isAvailableAdult(s, q)) : undefined;
        if (!incoming) delete p.rosterIncoming;
        let title = "村民名册";
        let sub = incoming ? `为 ${incoming.name} 选择一位电子厂在岗村民换岗。`
            : targetTower !== undefined ? `第 ${targetTower + 1} 塔 · 展开村民的「安排」即可换防或撤岗。`
                : p.rosterTarget === "factory" ? "电子厂 · 展开村民的「安排」即可进厂、换人或撤岗。"
                    : "点「安排」管理白天工作和夜间驻塔。";
        if (p.type === "history") {
            list = s.history.slice().reverse();
            if (rosterTab === 1) list = list.filter(q => s.favorites.includes(q.id));
            else list = list.slice(0, RULE.historyCap);
            title = "村落家谱";
            sub = `累计诞生 ${s.legacy.births} 人，荣休 ${s.legacy.retirees} 人。珍藏 ${s.favorites.length}/${RULE.favoriteCap}。`;
        }
        if (p.type === "partners") {
            list = s.people.filter(q => p.a ? canMarry(s, person(s, p.a), q) : s.people.some(other => canMarry(s, q, other)));
            title = p.a ? "选择另一半" : "选择成家村民";
            sub = "只列出可成家的成年单身男女，双方须未退休。\n直系亲属、兄弟姐妹不能成家。";
        }
        const rosterTop = 166;
        const listTop = roster && incoming ? rosterTop + 56 : rosterTop;
        const panelHeight = roster ? listTop + 3 * (PEOPLE_ROW.height + PEOPLE_ROW.gap) - PEOPLE_ROW.gap + UI.inset : UI.panelHeight;
        const box = ctx.modal(title, "", true, { width: UI.panelWidth, height: Math.min(panelHeight, (safeHeight ?? UI.panelHeight + 48) - 48) }, sub);
        const previous = p.back;
        if (previous) ctx.ui.backButton(box, () => ctx.open(previous, true));
        if (roster && incoming) {
            ctx.ui.button(box, "结束选人", UI.inset, rosterTop, 146, () => {
                delete p.rosterIncoming;
                p.preview = incoming.id;
                p.rosterFocus = incoming.id;
                ctx.refresh();
            }, C.muted, 45);
        }
        if (p.type === "history") {
            const gap = 10, width = (UI.contentWidth - (HISTORY_TABS.length - 1) * gap) / HISTORY_TABS.length;
            HISTORY_TABS.forEach((title, i) => {
                const button = ctx.ui.tabButton(box, title, UI.inset + (width + gap) * i, 114, width, 54, i === rosterTab, () => {
                    if (i === rosterTab) return;
                    const views = p.rosterViews ?? (p.rosterViews = []);
                    views[rosterTab] = p.scroll;
                    p.tab = i; p.scroll = views[i]; p.tabFeedback = true;
                    ctx.refresh();
                });
                if (i === rosterTab && p.tabFeedback) { replayButtonPress(button); delete p.tabFeedback; }
            });
        }
        if (p.type === "history" && rosterTab === 2) {
            const ancestors = s.heroCards?.history.slice().reverse() ?? [];
            const top = 188, step = 126, width = UI.contentWidth - UI.scrollGutter;
            const rows = new ScrollList(UI.contentWidth, box.height - top - UI.inset, Math.max(step, step * ancestors.length),
                p.scroll, offset => p.scroll = offset);
            rows.pos(UI.inset, top); box.addChild(rows);
            if (!ancestors.length) {
                ctx.ui.label(rows.content, "英雄寿终后会记入这里", 0, 48, width, 29, C.muted, false, 50).align = "center";
            }
            rows.setVirtualRows(ancestors.length, step, (index, row) => {
                const ancestor = ancestors[index], hero = HERO_CARD_ROSTER.find(entry => entry.actorId === ancestor.id)!;
                row.size(width, step - 12);
                ctx.art.panel(row, "panel_card", width, row.height);
                ctx.ui.image(row, hero.portrait, 14, 10, 88);
                ctx.ui.label(row, `${hero.name} · 第 ${ancestor.generation} 代`, 119, 14, width - 135, 29, C.ink, true, 47).overflow = Laya.Text.SHRINK;
                ctx.ui.label(row, `最高 ${ancestor.stars} 星 · 守住第 ${ancestor.wave} 波后寿终`,
                    119, 60, width - 135, 24, C.muted, false, 38).overflow = Laya.Text.SHRINK;
            });
            return;
        }
        if (!list.length) {
            const message = p.type === "history" ? rosterTab === 1 ? "暂无珍藏的先辈" : "村民寿终后会记入家谱"
                : p.type === "partners" ? "暂无符合条件的单身男女" : "暂时没有在册村民";
            const empty = ctx.ui.label(box, message, UI.inset, box.height / 2 - 72, UI.contentWidth, 32, C.muted, false, 144);
            empty.name = "emptyState";
            empty.align = "center";
            empty.valign = "middle";
            return;
        }
        const { height: rowHeight, gap, actionY, actionH } = PEOPLE_ROW, rowStep = rowHeight + gap;
        const context = selecting ? `为 ${person(s, p.a!).name} 选择另一半` : undefined;
        if (context) ctx.ui.label(box, context, UI.inset, 109, UI.contentWidth, 26, C.ink, true, 43);
        const top = roster ? listTop : p.type === "history" ? 183 : context ? 158 : 130;
        const expanded = roster && canStaff && !incoming ? list.findIndex(q => q.id === p.preview && isAvailableAdult(s, q)) : -1;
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
                residentCardText(ctx, row, "白天", 22, 19, 81, 54, 28, C.ink, true);
                residentCardText(ctx, row, "夜间", 22, 95, 81, 54, 28, C.ink, true);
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
                } else residentCardText(ctx, row, "工厂安排在白天调整", 108, 14, width - 124, 55, 25, C.muted);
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
            const trait = q.traits.length ? TRAITS[q.traits[0]][0] : "";
            const duty = stationed >= 0 ? `驻守第 ${stationed + 1} 塔` : q.id === staffing.patrol.captain ? PATROL.role : "空闲";
            const activity = p.type === "history" ? `第 ${q.generation} 代先辈`
                : isExploring(s, q.id) ? `探索中 · 还剩 ${expeditionNightsLeft(s.expedition!)} 夜`
                    : isElder(q) ? `养老还剩 ${q.elderNights} 夜`
                        : !q.adult ? `成长 ${q.growth}/${RULE.growNights} 夜`
                            : roster ? `白天 · ${q.job === "SEWING" ? "电子厂上班" : "空闲"}\n夜间 · ${duty}`
                                : [trait, `剩 ${q.nights} 夜`].filter(Boolean).join(" · ");
            const desc = `${coloredName(q)}\n${activity}`;
            const portrait = ctx.art.portraitId(q, p.type === "history");
            const entry = residentListItem(ctx, row, desc, portrait, () => {
                if (p.type === "history")
                    ctx.open({ type: "ancestor", id: q.id, back: p });
                else if (selecting) {
                    if (p.preview !== q.id) { p.preview = q.id; ctx.refresh(); }
                }
                else if (p.type === "partners") ctx.open({ type: "partners", a: q.id, back: p });
                else
                    ctx.open({ type: "person", id: q.id, back: p });
            }, roster ? q.job : undefined);
            if (selecting) ctx.ui.choiceState(entry, p.preview === q.id);
            if (p.type === "history") {
                const favorite = s.favorites.includes(q.id);
                if (favorite) ctx.ui.personRibbon(entry, "tag_favorite", true);
                ctx.ui.button(row, favorite ? "取消珍藏" : "珍藏", buttonRight - 152, actionY, 152,
                    () => ctx.send({ type: "FAVORITE", id: q.id }), favorite ? C.muted : C.gold, actionH,
                    !blocked && (favorite || s.favorites.length < RULE.favoriteCap));
                return;
            }
            if (roster) {
                row.name = `RosterPerson:${q.id}`;
                const canArrange = canStaff && isAvailableAdult(s, q);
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
                return;
            }
            if (p.type === "partners" && !p.a) {
                const ready = !blocked && day && Number.isSafeInteger(s.nextFamily + 1);
                ctx.ui.button(row, "选为第一位", buttonRight - 169, actionY, 169,
                    () => ctx.open({ type: "partners", a: q.id, back: p }), C.gold, actionH, ready);
                if (ready) ctx.ui.cellActionBadge(entry, "MarriagePartnerHint");
                return;
            }
            if (!selecting) return;
            const ready = !blocked && Number.isSafeInteger(s.nextFamily + 1);
            ctx.ui.button(row, "确认成家", buttonRight - 178, actionY, 178, () => {
                if (!ready || ctx.current !== p || p.pendingChoice || actionHintsBlocked(ctx.game)) return;
                const a = p.a!, b = q.id;
                p.pendingChoice = { accepted: next => next.families.some(f => f.partners.includes(a) && f.partners.includes(b)),
                    back: previous?.back ?? { type: "families", tab: 0 } };
                ctx.send({ type: "FAMILY", a, b });
            }, C.gold, actionH, ready);
            if (ready) ctx.ui.cellActionBadge(entry, "MarriageActionHint");
        });
        return;
    }
}
