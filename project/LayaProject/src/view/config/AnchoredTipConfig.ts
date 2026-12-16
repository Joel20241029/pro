import { UI } from "../UiTheme";

/** 已确认的建筑文字气泡，单位为720宽设计像素；高清底板与独立指角共享奶油纸色。
 * 箭头尖端为缩放原点，8px屋顶间隔避免压住建筑；字体/内边距只影响阅读与美术。
 */
export const ANCHORED_TIP = {
    bodyFrame: "panel_anchored_tip",
    width: 120, height: 64, inset: 12, font: 28,
    tailWidth: 20, tailHeight: 14, tailOverlap: 6, roofGap: 8,
    // 总时长沿用用户确认的2秒；出现/收起阶段沿原短提示节奏，改用以指角尖端为原点的缩放。
    seconds: UI.tipSeconds, growSeconds: .16, shrinkSeconds: .28
} as const;

/** 电动车用和旭勇说话相同的地图气泡。保持现有字号时需容纳完整的一行提示。 */
export const DELIVERY_SCOOTER_TIP = { text: "外卖大王勇哥的电动车！", width: 276 } as const;

/** 右侧活动栏已确认的前台提醒节奏，单位为秒。只影响提示频率和同一机会的曝光上限。
 * 同一活动即便切换奖励也要留出间隔，跨活动随机错开，等候期间不打断其他引导。 */
export const ACTIVITY_TIP = {
    idle: 5, minGap: 25, maxGap: 35, repeat: 90, claimLimit: 2, inviteLimit: 1,
    // 单次共 2.8 秒。横向裁开时保留文字大小，尖端始终锚定入口左侧的垂直中点。
    enter: .22, shake: .32, hold: 2.06, exit: .20, shakes: 2, amplitude: 5,
    // 720 逻辑宽下的纸框与九宫格内边距。纸框和指角始终与活动按钮水平对齐。
    height: 56, font: 26, pad: 20, chest: 42, iconGap: 3, pointer: 14, tailWidth: 24,
    // 横向指角根部有透明留白。抖动拉长时仍要盖住纸框右侧描边，只向框内延伸。
    tailOverlap: 9,
    maxText: 250, inviteInk: "#416631", numberInk: "#D75414",
    // panel_anchored_tip_tail 原画高 64，可见尖端在第 56 行。透明底边不计入箭头长度。
    tipRatio: 56 / 64
} as const;
