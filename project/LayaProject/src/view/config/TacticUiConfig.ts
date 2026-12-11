
import { LAOHU521 } from "../../config/Laohu521Config";
import { CHICKEN_STREAK } from "../../config/ChickenStreakConfig";
import { XUYONG_EXPRESS } from "../../config/XuyongExpressConfig";

/** 已确认的战技设计稿在720逻辑宽度下的排版参数。
 * 侧边徽章共享按压容器，卡片图标/文字/按钮分区；只影响表现，不参与学习资格或扣费。
 */
export const TACTIC_UI = {
    // 720 宽布局下，左列图文按圆形正面的中心排布，展开仍使用固定行距。
    side: { x: 6, size: 108, gap: 12, icon: 38, iconY: 22, textY: 58, font: 26 },
    // 确认面板集中展示解锁条件、费用及操作，单位为720宽布局中的逻辑像素。
    unlock: { width: 544, conditionY: 106, costY: 185, reasonY: 235, footerY: 274, cancelX: 55, cancelW: 170, confirmX: 249, confirmW: 258 }
} as const;

/** 分波解锁演出和两侧入口共用图标与身份。此处顺序用于解锁，界面各列独立排位。 */
export const SIDE_FEATURES = [
    { title: "排行", name: "RankingButton", panel: "ranking", icon: "icon_trophy", unlock: "好友守村榜", category: "system" },
    { title: "战技", name: "TacticsButton", panel: "tactics", icon: "icon_tactic_scroll", unlock: "守村战技", category: "regular" },
    { title: "任务", name: "DailyTasksButton", panel: "dailyTasks", icon: "icon_daily_tasks", unlock: "每日任务", category: "activity" },
    { title: "背包", name: "BackpackButton", panel: "backpack", icon: "icon_backpack", unlock: "背包", category: "regular" },
    { title: "商城", name: "ShopButton", panel: "shop", icon: "icon_shop", unlock: "商城", category: "regular" },
    { title: LAOHU521.title, name: "Laohu521Button", panel: "laohu521", icon: "laohu521_mouse", unlock: LAOHU521.title, category: "activity" },
    { title: CHICKEN_STREAK.title, name: "ChickenStreakButton", panel: "chickenStreak", icon: CHICKEN_STREAK.head, unlock: CHICKEN_STREAK.title, category: "activity" },
    { title: "宅急送", name: "XuyongExpressButton", panel: "xuyongExpress", icon: XUYONG_EXPRESS.meal, unlock: XUYONG_EXPRESS.title, category: "activity" },
] as const;
