import { EXPEDITION } from "../../config/ExpeditionConfig";

/** 已确认的战技设计稿在720逻辑宽度下的排版参数。
 * 侧边徽章共享按压容器，卡片图标/文字/按钮分区；只影响表现，不参与学习资格或扣费。
 */
export const TACTIC_UI = {
    // 侧栏按钮保持原尺寸与行距，超过城墙也继续竖排。
    side: { x: 6, size: 96, gap: 12, icon: 44, iconY: 8, textY: 55, font: 26 },
    // 确认面板集中展示解锁条件、费用及操作，单位为720宽布局中的逻辑像素。
    unlock: { width: 544, conditionY: 106, costY: 185, reasonY: 235, footerY: 274, cancelX: 55, cancelW: 170, confirmX: 249, confirmW: 258 },
    // 怜悯确认框使用独立边距与扣费行。缺料提示保留专行，按钮果冻回弹也留有余量。
    mercy: {
        width: 620, inset: 44, questionY: 117, effectY: 173, effectH: 80,
        costY: 276, costH: 60, readoutH: 46, reasonY: 351,
        footerY: 395, cancelX: 56, cancelW: 170, confirmX: 246, confirmW: 268
    }
} as const;

/** 分波解锁演出和两侧入口共用图标与身份。此处顺序用于解锁，界面各列独立排位。 */
export const SIDE_FEATURES = [
    { title: "排行", name: "RankingButton", panel: "ranking", icon: "icon_trophy", unlock: "好友守村榜" },
    { title: "战技", name: "TacticsButton", panel: "tactics", icon: "icon_tactic_scroll", unlock: "守村战技" },
    { title: "任务", name: "DailyTasksButton", panel: "dailyTasks", icon: "icon_daily_tasks", unlock: "每日任务" },
    { title: "背包", name: "BackpackButton", panel: "backpack", icon: "icon_backpack", unlock: "背包" },
    { title: "商城", name: "ShopButton", panel: "shop", icon: "icon_shop", unlock: "商城" },
    { title: EXPEDITION.name, name: "ExpeditionButton", panel: "expedition", icon: "icon_expedition_521", unlock: EXPEDITION.name }
] as const;
