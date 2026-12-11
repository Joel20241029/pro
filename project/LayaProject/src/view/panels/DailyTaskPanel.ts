import { DAILY_TASKS, TaskKind } from "../../config/DailyTaskConfig";
import { tacticDefinition } from "../../config/TacticConfig";
import { ITEMS } from "../../config/ShopConfig";
import { DailyTask, activeDailyTasks, dailyTaskStatus } from "../../game/DailyTaskState";
import { dailyTasksNeedRefresh } from "../../game/DailyTasks";
import { ENEMIES } from "../../game/GameConfig";
import { GameState } from "../../game/GameState";
import { actionHintsBlocked } from "../ActionHints";
import { ScrollList } from "../ScrollList";
import { C, UI } from "../UiTheme";
import { PanelContext } from "./PanelContext";

/** 任务名、条件和进度共用卡片中线，奖品和领取操作分列两侧。 */
const TASK_PANEL = { top: 119, cardHeight: 188, gap: 14, cardWidth: UI.contentWidth, footer: 76, emptyHeight: 120 };
const CARD = {
    title: { inset: 28, y: 14, height: 44 },
    condition: { inset: 28, y: 59, height: 34 },
    reward: { center: 82, iconY: 70, iconSize: 64, labelY: 149, labelWidth: 128, labelHeight: 33 },
    bar: { width: 284, y: 107, height: 40 },
    claim: { x: 456, width: 126, height: 64 },
    // 进度数字同时压在米色槽和绿填充上，这一深色在两种底色上都保有对比度。
    progressInk: "#39291f"
} as const;
const ORDER = { ready: 0, active: 1, claimed: 2 } as const;

function taskCopy(task: DailyTask): [title: string, condition?: string] {
    const { kind, goal } = task;
    const copy: Record<TaskKind, [string, string?]> = {
        win: [`守住 ${goal} 波`],
        kills: [`击倒 ${goal} 只来敌`, "胜局累计"],
        gateHealth: ["保卫城门", `守胜 · 耐久 ≥ ${goal}%`],
        gateHits: ["保卫城门", `守胜 · 撞门 ≤ ${goal} 次`],
        enemyKind: task.enemy ? [`击倒 ${goal} 只${ENEMIES[task.enemy].name}`, "胜局累计"] : [""],
        enemyTypes: [`击倒 ${goal} 种小怪`, "单场守胜"],
        casts: [`发动 ${goal} 次战技`, "胜局累计"],
        equipped: task.tactic ? [tacticDefinition(task.tactic).name, "发动一次并守胜"] : [""],
        towersHit: [`${goal} 座塔命中`, "单场守胜"],
        arrowHits: [`樱桃弹命中 ${goal} 只来敌`, "单场守胜"],
        stoneSplash: [`核桃弹一击命中 ${goal} 只`, "单场守胜"],
        peaBurst: ["触发 " + goal + " 次豌豆三连发", "单场守胜"],
        bambooPierce: ["春笋弹一发命中 " + goal + " 只", "单场守胜"],
        frostHits: [`秋葵弹减速 ${goal} 只来敌`, "单场守胜"],
        sewCoins: ["工厂追加累计", "守村成功后累计"],
        towerBuild: ["建造防塔", "在空塔位建造"], towerUpgrade: ["升级防塔"], factoryUpgrade: ["升级电子厂"],
        gateUpgrade: ["加固城门"], repair: ["修复城门"],
        houseBuild: ["增建民居"], marriage: ["安排成家"],
        child: ["迎接孩子"], operator: ["安排驻塔", "填补空岗"]
    };
    return copy[kind];
}

export function drawDailyTaskPanel(ctx: PanelContext, s: GameState, claim: (task: DailyTask, date: string, icon: Laya.Sprite) => void,
    availableHeight = Infinity) {
    const spec = TASK_PANEL, date = ctx.game.taskDate, day = activeDailyTasks(s, date);
    const tasks = (day?.tasks ?? []).map(task => ({ task, status: dailyTaskStatus(task) }))
        .sort((a, b) => ORDER[a.status] - ORDER[b.status]);
    const cards = tasks.length ? tasks.length * (spec.cardHeight + spec.gap) - spec.gap : spec.emptyHeight;
    const height = Math.min(spec.top + cards + spec.footer, availableHeight);
    const viewport = height - spec.top - spec.footer;
    const canClaim = s.phase === "DAY" && !actionHintsBlocked(ctx.game);
    const box = ctx.modal("每日任务", "", true, { width: UI.panelWidth, height },
        `每日最多 ${DAILY_TASKS.limit} 项，道具奖励放入背包。本地时间 00:00 刷新，未领取的旧奖励失效。`);
    const panel = ctx.current, list = tasks.length && cards > viewport
        ? new ScrollList(spec.cardWidth + UI.scrollGutter, viewport, cards, panel?.scroll,
            offset => { if (panel) panel.scroll = offset; }) : null;
    if (list) {
        list.pos(UI.inset, spec.top);
        box.addChild(list);
    }

    if (!tasks.length)
        ctx.ui.label(box, dailyTasksNeedRefresh(s, date) ? "今日任务正在生成" : "今天暂无可安排的任务",
            34, spec.top + 30, spec.cardWidth, 28, C.cream, true, 60).align = "center";
    for (const [index, { task, status }] of tasks.entries()) {
        const card = new Laya.Sprite().size(spec.cardWidth, spec.cardHeight); card.name = `DailyTask:${task.kind}`;
        card.pos(list ? 0 : UI.inset, (list ? 0 : spec.top) + index * (spec.cardHeight + spec.gap));
        ctx.art.panel(card, status === "claimed" ? "panel_card_disabled" : "panel_card", spec.cardWidth, spec.cardHeight);
        (list?.content ?? box).addChild(card);
        const [name, requirement] = taskCopy(task);
        const rewardLayout = CARD.reward;
        card.graphics.drawCircle(rewardLayout.center, rewardLayout.iconY + rewardLayout.iconSize / 2, 37, C.petalCenter);
        const reward = ITEMS[task.reward], icon = ctx.ui.image(card, reward.icon,
            rewardLayout.center - rewardLayout.iconSize / 2, rewardLayout.iconY, rewardLayout.iconSize);
        icon.name = "TaskRewardIcon";
        const rewardName = ctx.ui.label(card, reward.name, rewardLayout.center - rewardLayout.labelWidth / 2,
            rewardLayout.labelY, rewardLayout.labelWidth, 24, C.timber, true, rewardLayout.labelHeight);
        rewardName.name = "TaskRewardName";
        rewardName.align = "center"; rewardName.wordWrap = false; rewardName.overflow = Laya.Text.SHRINK;
        const title = ctx.ui.label(card, name, CARD.title.inset, CARD.title.y, spec.cardWidth - 2 * CARD.title.inset,
            32, C.ink, true, CARD.title.height);
        title.name = "TaskTitle";
        title.align = "center"; title.wordWrap = false; title.overflow = Laya.Text.SHRINK;
        if (requirement) {
            const condition = ctx.ui.label(card, requirement, CARD.condition.inset, CARD.condition.y,
                spec.cardWidth - 2 * CARD.condition.inset, 25, C.muted, false, CARD.condition.height);
            condition.name = "TaskCondition";
            condition.align = "center"; condition.wordWrap = false; condition.overflow = Laya.Text.SHRINK;
        }
        const bar = CARD.bar, x = (spec.cardWidth - bar.width) / 2, corner = bar.height / 2;
        card.graphics.drawRoundRect(x, bar.y, bar.width, bar.height, corner, corner, corner, corner, C.paper, C.trim, 1.5);
        if (task.progress > 0) {
            const fill = (bar.width - 4) * task.progress / task.goal;
            const radius = Math.min(corner - 2, fill / 2);
            card.graphics.drawRoundRect(x + 2, bar.y + 2, fill, bar.height - 4, radius, radius, radius, radius, C.fern);
        }
        const oneNight = task.kind === "gateHits" || task.kind === "gateHealth";
        const fraction = oneNight ? `${Number(task.progress === task.goal)}/1` : `${task.progress}/${task.goal}`;
        if (task.kind === "sewCoins") {
            const coin = ctx.ui.iconValue(card, "icon_coin", fraction, x, bar.y, bar.width, bar.height, CARD.progressInk, 27);
            coin.name = "TaskProgressCoin";
            (coin.parent as Laya.Sprite).name = "TaskProgress";
        } else {
            const progress = ctx.ui.label(card, fraction, x, bar.y, bar.width, 27, CARD.progressInk, true, bar.height);
            progress.name = "TaskProgress";
            progress.align = "center"; progress.valign = "middle"; progress.wordWrap = false;
        }
        const action = CARD.claim, actionY = bar.y + (bar.height - action.height) / 2;
        const claimable = canClaim && status === "ready";
        if (claimable) {
            ctx.ui.button(card, "领取", action.x, actionY, action.width,
                () => claim(task, day!.date, icon), C.gold, action.height);
            ctx.ui.cellActionBadge(card, "ClaimRewardHint");
        } else if (status === "claimed")
            ctx.ui.label(card, "已领取", action.x, bar.y, action.width, 25, C.muted, false, bar.height).align = "center";
    }
    ctx.ui.label(box, "每天 00:00 刷新", UI.inset, height - spec.footer + 19, spec.cardWidth, 24, C.cream, false, 38).align = "center";
}
