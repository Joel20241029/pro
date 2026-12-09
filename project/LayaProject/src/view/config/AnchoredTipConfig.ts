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

/** 地图住宅的显示名，扩建仍沿用原建筑根。 */
export const HOUSE_TIP_NAMES: Readonly<Record<string, string>> = {
    "building:house-a": "佟楼"
};

/** 电动车用和旭勇说话相同的地图气泡。保持现有字号时需容纳完整的一行提示。 */
export const DELIVERY_SCOOTER_TIP = { text: "外卖大王勇哥的电动车！", width: 276 } as const;
