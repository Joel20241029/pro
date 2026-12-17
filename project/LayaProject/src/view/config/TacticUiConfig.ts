import { CLINIC } from "../../config/ClinicConfig";
import { LAOHU521 } from "../../config/Laohu521Config";
import { CHICKEN_STREAK } from "../../config/ChickenStreakConfig";
import { XUYONG_EXPRESS } from "../../config/XuyongExpressConfig";

/** 已确认的战技设计稿在720逻辑宽度下的排版参数。
 * 侧边徽章共享按压容器，卡片图标/文字/按钮分区；只影响表现，不参与学习资格或扣费。
 */
export const TACTIC_UI = {
    // 720 宽布局下，左列热区以固定间距排列，图文尺寸由 HUD.sideButton 控制。
    side: { x: 6, size: 108, gap: 9 }
} as const;

/** 分波解锁演出沿用原图标，侧栏图文使用 hud_side_ 加面板名。此处顺序用于解锁，界面各列独立排位。 */
export const SIDE_FEATURES = [
    { title: "排行", name: "RankingButton", panel: "ranking", icon: "icon_trophy", unlock: "好友守村榜", category: "system" },
    { title: "任务", name: "DailyTasksButton", panel: "dailyTasks", icon: "icon_daily_tasks", unlock: "每日任务", category: "activity" },
    { title: "背包", name: "BackpackButton", panel: "backpack", icon: "icon_backpack", unlock: "背包", category: "regular" },
    { title: "商城", name: "ShopButton", panel: "shop", icon: "icon_shop", unlock: "商城", category: "regular" },
    { title: LAOHU521.title, name: "Laohu521Button", panel: "laohu521", icon: "laohu521_mouse", unlock: LAOHU521.title, category: "activity" },
    { title: CHICKEN_STREAK.title, name: "ChickenStreakButton", panel: "chickenStreak", icon: CHICKEN_STREAK.head, unlock: CHICKEN_STREAK.title, category: "activity" },
    { title: "宅急送", name: "XuyongExpressButton", panel: "xuyongExpress", icon: XUYONG_EXPRESS.meal, unlock: XUYONG_EXPRESS.title, category: "activity" },
    { title: "诊所", name: "ClinicButton", panel: "clinic", icon: "hud_side_clinic", unlock: CLINIC.title, category: "activity" },
] as const;
