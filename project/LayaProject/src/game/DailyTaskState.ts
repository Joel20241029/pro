import { DAILY_TASKS, OLD_TASK_REWARDS, DENSE_TASK_GOALS, TASK_GOALS, TaskKind, DailyTaskReward, featureUnlocked } from "../config/DailyTaskConfig";
import { TACTICS } from "../config/TacticConfig";
import { validGiftDate } from "./DailyRation";
import { ENEMIES, EnemyKind } from "./GameConfig";
import type { GameState } from "./GameState";

export interface DailyTask {
    kind: TaskKind;
    goal: number;
    progress: number;
    enemy?: EnemyKind;
    tactic?: string;
    reward: DailyTaskReward;
    claimed: boolean;
    /** 红包改约后保留原任务键与奖励，进度只在下次胜利时从零变为满额。 */
    favor?: true;
}
export interface DailyTaskDay { date: string; tasks: DailyTask[]; }

export function convertOldTaskRewards(day: DailyTaskDay | undefined) {
    if (!day) return;
    for (const task of day.tasks) {
        if (!task.claimed && Object.prototype.hasOwnProperty.call(OLD_TASK_REWARDS, task.reward))
            task.reward = OLD_TASK_REWARDS[task.reward as keyof typeof OLD_TASK_REWARDS];
    }
}

export function favorTargets(day: DailyTaskDay) {
    if (day.tasks.some(task => task.favor)) return [];
    return day.tasks.filter(task => dailyTaskStatus(task) === "active" && (task.kind !== "win" || task.goal - task.progress > 1));
}

export function activeDailyTasks(s: GameState, date: string) {
    return s.dailyTasks?.date === date ? s.dailyTasks : undefined;
}

export function dailyTaskStatus(task: DailyTask): "claimed" | "active" | "ready" {
    if (task.claimed) return "claimed";
    if (task.progress < task.goal) return "active";
    return "ready";
}
export function dailyTasksClaimable(s: GameState, date: string) {
    return s.phase === "DAY" && (activeDailyTasks(s, date)?.tasks.some(task => dailyTaskStatus(task) === "ready") ?? false);
}

export function claimDailyTask(s: GameState, kind: TaskKind, issuedDate: string, date: string) {
    if (!featureUnlocked(s.legacy.bestNight, "dailyTasks") || s.phase !== "DAY") throw new Error("请在备战时领取任务奖励");
    const task = issuedDate === date ? activeDailyTasks(s, date)?.tasks.find(t => t.kind === kind) : undefined;
    if (!task) throw new Error("这项每日任务已刷新");
    switch (dailyTaskStatus(task)) {
        case "ready": task.claimed = true; return task.reward;
        case "active": throw new Error("尚未完成任务");
        case "claimed": throw new Error("该奖励已经领取");
    }
}

export function validDailyTaskDay(day: DailyTaskDay): boolean {
    if (!day || !validGiftDate(day.date) || !Array.isArray(day.tasks) || day.tasks.length > DAILY_TASKS.limit) return false;
    if (new Set(day.tasks.map(task => task?.kind)).size !== day.tasks.length) return false;
    if (day.tasks.filter(task => task?.favor).length > 1) return false;
    const inRange = (value: number, min: number, max: number) => Number.isInteger(value) && value >= min && value <= max;
    return day.tasks.every(task => {
        if (!task || !Object.prototype.hasOwnProperty.call(TASK_GOALS, task.kind)) return false;
        const [min, max] = TASK_GOALS[task.kind];
        const denseGoal = task.kind === "kills" || task.kind === "enemyKind" ? DENSE_TASK_GOALS[task.kind] : null;
        const goalValid = inRange(task.goal, task.kind === "gateHealth" ? 1 : min, max) ||
            (denseGoal !== null && inRange(task.goal, denseGoal[0], denseGoal[1]));
        return goalValid &&
            inRange(task.progress, 0, task.goal) && typeof task.claimed === "boolean" && (!task.claimed || task.progress === task.goal) &&
            (task.favor === undefined || task.favor === true && (task.progress === 0 || task.progress === task.goal) &&
                (task.kind !== "win" || task.goal > 1)) &&
            (task.reward === DAILY_TASKS.last || DAILY_TASKS.pool.some(id => id === task.reward) ||
                typeof task.reward === "string" && Object.prototype.hasOwnProperty.call(OLD_TASK_REWARDS, task.reward)) &&
            (task.kind === "enemyKind" ? ENEMIES[task.enemy!]?.boss === false : task.enemy === undefined) &&
            (task.kind === "equipped" ? typeof task.tactic === "string" && TACTICS.some(t => t.id === task.tactic) : task.tactic === undefined);
    });
}
